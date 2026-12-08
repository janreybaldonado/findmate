from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APITestCase

from accounts.models import User
from audit.models import AuditLog
from catalog.models import Category, Item, Location, PrivacyRule
from claims.models import Claim
from evaluation import instrument as ins


def mk_user(email, role=User.Role.STUDENT, **kw):
    u = User.objects.create(username=email, email=email, role=role, first_name=kw.pop("first", "Test"), last_name=kw.pop("last", role), **kw)
    u.set_password("Passw0rd!x")
    u.save()
    return u


class Base(APITestCase):
    def setUp(self):
        self.cat = Category.objects.create(name="Electronics", slug="electronics")
        self.sens = Category.objects.create(name="Documents & IDs", slug="documents-ids", is_sensitive=True)
        self.loc = Location.objects.create(name="Library")
        PrivacyRule.objects.create(name="phone", pattern=r"\b09\d{9}\b", replacement="[number hidden]")
        PrivacyRule.objects.create(name="student no", pattern=r"\b\d{4}-\d{5}\b", replacement="[ID no. hidden]")
        self.staff = mk_user("staff@t.local", User.Role.STAFF)
        self.security = mk_user("sec@t.local", User.Role.SECURITY)
        self.admin = mk_user("admin@t.local", User.Role.ADMIN)
        self.student = mk_user("stu@t.local")
        self.other = mk_user("stu2@t.local")
        today = timezone.localdate()
        self.item = Item.objects.create(
            title="Black earbuds call 09171234567", category=self.cat, color="Black", brand="Soundcore",
            description="Owner ID 2024-00123 inside", location_found=self.loc, date_found=today - timedelta(days=2),
            serial_number="SC-A3948-77XK", identifying_marks="white star sticker on case lid", logged_by=self.staff,
        )
        self.id_item = Item.objects.create(
            title="Student ID of JUAN DELA CRUZ", category=self.sens, location_found=self.loc,
            date_found=today - timedelta(days=1), identifying_marks="laminated edge peeling", logged_by=self.staff,
        )

    def auth(self, user):
        self.client.force_authenticate(user)

    def claim_payload(self, item=None, **over):
        data = {
            "item": (item or self.item).id,
            "proof_description": "Black Soundcore earbuds with a white star sticker on the case lid.",
            "proof_serial": "SC-A3948-77XK",
            "proof_lost_date": str(timezone.localdate() - timedelta(days=3)),
            "proof_lost_location": "Library 2nd floor",
            "consent_given": True,
        }
        data.update(over)
        return data


class PublicCatalogPrivacyTests(Base):
    def test_public_list_never_leaks_private_fields(self):
        r = self.client.get("/api/catalog/")
        self.assertEqual(r.status_code, 200)
        body = r.content.decode()
        for secret in ["SC-A3948-77XK", "white star sticker", "09171234567", "2024-00123", "JUAN", "surrendered", "private_notes"]:
            self.assertNotIn(secret, body, f"{secret!r} leaked in public catalog")
        row = next(x for x in r.data["results"] if x["id"] == self.item.id)
        self.assertTrue(row["has_serial_number"])
        self.assertEqual(row["location_found"], "Campus")
        self.assertEqual(row["color"], "")
        self.assertEqual(row["brand"], "")
        self.assertIn("[number hidden]", row["title"])
        self.assertIn("[ID no. hidden]", row["description"])

    def test_sensitive_category_is_withheld(self):
        row = next(x for x in self.client.get("/api/catalog/").data["results"] if x["id"] == self.id_item.id)
        self.assertEqual(row["title"], "Documents & IDs (details withheld)")
        self.assertEqual(row["description"], "")
        self.assertIsNone(row["photo"])

    def test_search_cannot_probe_sensitive_titles_or_private_fields(self):
        self.assertEqual(self.client.get("/api/catalog/?q=JUAN").data["count"], 0)
        self.assertEqual(self.client.get("/api/catalog/?q=SC-A3948").data["count"], 0)
        self.assertEqual(self.client.get("/api/catalog/?q=sticker").data["count"], 0)
        self.assertEqual(self.client.get("/api/catalog/?q=soundcore").data["count"], 0)
        self.assertEqual(self.client.get("/api/catalog/?q=documents").data["count"], 1)

    def test_public_filters(self):
        self.assertEqual(self.client.get("/api/catalog/?category=electronics").data["count"], 1)
        self.assertEqual(self.client.get(f"/api/catalog/?location={self.loc.id}").data["count"], 2)
        self.assertEqual(self.client.get("/api/locations/").status_code, 401)
        self.auth(self.security)
        self.assertEqual(self.client.get("/api/locations/").status_code, 200)
        future = timezone.localdate() + timedelta(days=1)
        self.assertEqual(self.client.get(f"/api/catalog/?date_from={future}").data["count"], 0)

    def test_stale_token_does_not_break_public_catalog(self):
        self.client.credentials(HTTP_AUTHORIZATION="Token deadbeef")
        self.assertEqual(self.client.get("/api/catalog/").status_code, 200)

    def test_staff_endpoints_require_osas(self):
        self.assertEqual(self.client.get("/api/staff/items/").status_code, 401)
        self.auth(self.student)
        self.assertEqual(self.client.get("/api/staff/items/").status_code, 403)
        self.auth(self.staff)
        self.assertEqual(self.client.get("/api/staff/items/").status_code, 200)

    def test_security_cannot_edit_private_item_fields(self):
        self.auth(self.security)
        r = self.client.patch(f"/api/staff/items/{self.item.id}/", {
            "serial_number": "ATTACKER-SET-VALUE",
            "identifying_marks": "changed by security",
            "private_notes": "changed by security",
        }, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.item.refresh_from_db()
        self.assertEqual(self.item.serial_number, "SC-A3948-77XK")
        self.assertEqual(self.item.identifying_marks, "white star sticker on case lid")
        self.assertEqual(self.item.private_notes, "")
        self.assertEqual(r.data["serial_number"], "")


class ClaimWorkflowTests(Base):
    def test_full_two_step_flow(self):
        self.auth(self.student)
        r = self.client.post("/api/claims/", self.claim_payload(), format="json")
        self.assertEqual(r.status_code, 201, r.data)
        cid = r.data["id"]
        self.assertIsNone(r.data["claim_code"])  # no claim pass before verification
        claim = Claim.objects.get(pk=cid)
        self.assertGreaterEqual(claim.match_score, 90)

        # claimant cannot approve or schedule before verification
        self.assertEqual(self.client.post(f"/api/staff/claims/{cid}/approve/").status_code, 403)
        r = self.client.post(f"/api/claims/{cid}/schedule/", {"pickup_schedule": "2030-01-01T09:00"}, format="json")
        self.assertEqual(r.status_code, 400)

        self.auth(self.staff)
        r = self.client.post(f"/api/staff/claims/{cid}/approve/", {"remarks": "ok"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.item.refresh_from_db()
        self.assertEqual(self.item.status, Item.Status.RESERVED)

        self.auth(self.student)
        mine = self.client.get(f"/api/claims/{cid}/").data
        self.assertTrue(mine["claim_code"])
        # schedule: weekend rejected, weekday inside hours accepted
        d = timezone.localdate()
        while d.weekday() != 5:
            d += timedelta(days=1)
        with override_settings(CLAIM_PICKUP_DEADLINE_DAYS=30):
            Claim.objects.filter(pk=cid).update(pickup_deadline=d + timedelta(days=10))
            r = self.client.post(f"/api/claims/{cid}/schedule/", {"pickup_schedule": f"{d}T10:00"}, format="json")
            self.assertEqual(r.status_code, 400)
            mon = d + timedelta(days=2)
            r = self.client.post(f"/api/claims/{cid}/schedule/", {"pickup_schedule": f"{mon}T07:00"}, format="json")
            self.assertEqual(r.status_code, 400)
            r = self.client.post(f"/api/claims/{cid}/schedule/", {"pickup_schedule": f"{mon}T10:30"}, format="json")
            self.assertEqual(r.status_code, 200, r.data)

        # hand-off: security scans the pass and releases after ID check
        self.auth(self.security)
        scan = self.client.post("/api/staff/scan/", {"code": f"FM-CLAIM:{mine['claim_code']}"}, format="json")
        self.assertEqual(scan.status_code, 200)
        self.assertEqual(scan.data["type"], "claim")
        self.assertIsNone(scan.data["claim"]["proof_description"])           # least privilege
        self.assertEqual(scan.data["claim"]["item"]["serial_number"], "")    # private fields blanked
        r = self.client.post(f"/api/staff/claims/{cid}/release/", {}, format="json")
        self.assertEqual(r.status_code, 400)  # must confirm ID was checked
        r = self.client.post(f"/api/staff/claims/{cid}/release/", {"id_verified": True}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        self.item.refresh_from_db()
        self.assertEqual(self.item.status, Item.Status.RELEASED)
        actions = set(AuditLog.objects.values_list("action", flat=True))
        self.assertTrue({"claim.submit", "claim.approve", "claim.release", "claim.schedule", "scan.lookup"} <= actions)

        # a released item can't be claimed again
        self.auth(self.other)
        self.assertEqual(self.client.post("/api/claims/", self.claim_payload(), format="json").status_code, 400)

    def test_validation_rules(self):
        self.auth(self.student)
        self.assertEqual(self.client.post("/api/claims/", self.claim_payload(consent_given=False), format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/claims/", self.claim_payload(proof_description="too short"), format="json").status_code, 400)
        late = str(timezone.localdate())
        self.assertEqual(self.client.post("/api/claims/", self.claim_payload(proof_lost_date=late), format="json").status_code, 400)
        self.assertEqual(self.client.post("/api/claims/", self.claim_payload(), format="json").status_code, 201)
        self.assertEqual(self.client.post("/api/claims/", self.claim_payload(), format="json").status_code, 400)  # duplicate

    def test_competing_claims_only_one_verified(self):
        self.auth(self.student)
        c1 = self.client.post("/api/claims/", self.claim_payload(), format="json").data["id"]
        self.auth(self.other)
        c2 = self.client.post("/api/claims/", self.claim_payload(proof_serial="", proof_description="Black earbuds I lost in the library last week."), format="json").data["id"]
        self.assertLess(Claim.objects.get(pk=c2).match_score, Claim.objects.get(pk=c1).match_score)
        self.auth(self.staff)
        self.assertEqual(self.client.post(f"/api/staff/claims/{c1}/approve/").status_code, 200)
        self.assertEqual(Claim.objects.get(pk=c2).status, Claim.Status.REJECTED)
        # item is reserved, so a second approval is impossible and the public listing is not claimable
        pub = self.client.get(f"/api/catalog/{self.item.id}/").data
        self.assertFalse(pub["claimable"])

    def test_reject_requires_reason_and_cancel_restores_item(self):
        self.auth(self.student)
        cid = self.client.post("/api/claims/", self.claim_payload(), format="json").data["id"]
        self.auth(self.staff)
        self.assertEqual(self.client.post(f"/api/staff/claims/{cid}/reject/", {}, format="json").status_code, 400)
        self.client.post(f"/api/staff/claims/{cid}/approve/")
        self.auth(self.student)
        self.client.post(f"/api/claims/{cid}/cancel/")
        self.item.refresh_from_db()
        self.assertEqual(self.item.status, Item.Status.STORED)

    def test_other_users_cannot_read_my_claim(self):
        self.auth(self.student)
        cid = self.client.post("/api/claims/", self.claim_payload(), format="json").data["id"]
        self.auth(self.other)
        self.assertEqual(self.client.get(f"/api/claims/{cid}/").status_code, 404)

    def test_expiry_returns_item_to_catalog(self):
        from django.core.management import call_command
        self.auth(self.student)
        cid = self.client.post("/api/claims/", self.claim_payload(), format="json").data["id"]
        self.auth(self.staff)
        self.client.post(f"/api/staff/claims/{cid}/approve/")
        Claim.objects.filter(pk=cid).update(pickup_deadline=timezone.localdate() - timedelta(days=1))
        call_command("maintenance", verbosity=0)
        self.item.refresh_from_db()
        self.assertEqual(self.item.status, Item.Status.STORED)
        self.assertEqual(Claim.objects.get(pk=cid).status, Claim.Status.EXPIRED)


class RetentionTests(Base):
    def test_retention_flags_and_disposal(self):
        old = Item.objects.create(title="Old umbrella", category=self.cat, location_found=self.loc,
                                  date_found=timezone.localdate() - timedelta(days=200), logged_by=self.staff)
        soon = Item.objects.create(title="Almost old", category=self.cat, location_found=self.loc,
                                   date_found=timezone.localdate() - timedelta(days=175), logged_by=self.staff)
        self.assertEqual(old.retention_status, "overdue")
        self.assertEqual(soon.retention_status, "due_soon")
        self.assertEqual(self.item.retention_status, "ok")

        self.auth(self.staff)
        data = self.client.get("/api/staff/retention/").data
        self.assertEqual(data["summary"]["overdue"], 1)
        self.assertEqual(data["summary"]["due_soon"], 1)
        csv_r = self.client.get("/api/staff/reports/disposal.csv?type=pending")
        self.assertIn(old.tracking_code, csv_r.content.decode())

        # cannot dispose an item that has not reached its limit, nor without remarks
        r = self.client.post("/api/staff/retention/dispose/", {"item_ids": [soon.id], "method": "donated", "remarks": "memo 1"}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/staff/retention/dispose/", {"item_ids": [old.id], "method": "donated", "remarks": ""}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/staff/retention/dispose/", {"item_ids": [old.id], "method": "donated", "remarks": "Donated to the Red Cross, memo 12"}, format="json")
        self.assertEqual(r.status_code, 200, r.data)
        old.refresh_from_db()
        self.assertEqual(old.status, Item.Status.DISPOSED)
        self.assertEqual(old.disposed_by, self.staff)
        self.assertIn(old.tracking_code, self.client.get("/api/staff/reports/disposal.csv?type=disposed").content.decode())

        self.auth(self.security)  # security cannot dispose
        r = self.client.post("/api/staff/retention/dispose/", {"item_ids": [soon.id], "method": "donated", "remarks": "x" * 8}, format="json")
        self.assertEqual(r.status_code, 403)

    def test_tracking_codes_are_sequential(self):
        a, b = Item.objects.order_by("id")[:2]
        self.assertTrue(a.tracking_code.endswith("0001"))
        self.assertTrue(b.tracking_code.endswith("0002"))

    def test_dashboard(self):
        self.auth(self.security)
        r = self.client.get("/api/staff/dashboard/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.data["totals"]["logged"], 2)


class AuthAndUserTests(Base):
    def test_register_login_roles(self):
        r = self.client.post("/api/auth/register/", {
            "email": "new@t.local", "password": "Str0ng!pass", "first_name": "N", "last_name": "U",
            "id_number": "2024-00999", "role": "admin",  # attempt to self-register as admin
        }, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/auth/register/", {
            "email": "new@t.local", "password": "Str0ng!pass", "first_name": "N", "last_name": "U", "id_number": "2024-00999",
        }, format="json")
        self.assertEqual(r.status_code, 201)
        self.assertEqual(r.data["user"]["role"], "student")
        self.assertFalse(r.data["user"]["is_osas"])
        r = self.client.post("/api/auth/login/", {"identifier": "NEW@t.local", "password": "Str0ng!pass"}, format="json")
        self.assertEqual(r.status_code, 200)
        r = self.client.post("/api/auth/login/", {"identifier": "new@t.local", "password": "wrong"}, format="json")
        self.assertEqual(r.status_code, 400)

    def test_only_admin_manages_users(self):
        self.auth(self.staff)
        self.assertEqual(self.client.get("/api/staff/users/").status_code, 403)
        self.auth(self.admin)
        r = self.client.post("/api/staff/users/", {"email": "g@t.local", "first_name": "G", "last_name": "H", "role": "security", "password": "Str0ng!pass9"}, format="json")
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(User.objects.get(email="g@t.local").role, "security")


class EvaluationTests(Base):
    def answers(self, v):
        return {c: v for c in ins.all_item_codes()}

    def test_submit_and_aggregate(self):
        self.auth(self.student)
        r = self.client.post("/api/evaluation/submit/", {"respondent_type": "student", "answers": {"fs1": 5}}, format="json")
        self.assertEqual(r.status_code, 400)
        r = self.client.post("/api/evaluation/submit/", {"respondent_type": "student", "answers": self.answers(5)}, format="json")
        self.assertEqual(r.status_code, 201)
        r = self.client.post("/api/evaluation/submit/", {"respondent_type": "student", "answers": self.answers(5)}, format="json")
        self.assertEqual(r.status_code, 400)  # one response per person
        self.auth(self.other)
        mismatch = self.client.post("/api/evaluation/submit/", {"respondent_type": "faculty", "answers": self.answers(4)}, format="json")
        self.assertEqual(mismatch.status_code, 400)
        faculty = mk_user("faculty@t.local", User.Role.FACULTY)
        self.auth(faculty)
        submitted = self.client.post("/api/evaluation/submit/", {"respondent_type": "faculty", "answers": self.answers(4)}, format="json")
        self.assertEqual(submitted.status_code, 201, submitted.data)
        self.auth(self.staff)
        res = self.client.get("/api/staff/evaluation/results/").data
        self.assertEqual(res["respondents"], 2)
        self.assertEqual(res["overall_mean"], 4.5)
        self.assertEqual(res["overall_interpretation"], "Excellent")
        self.assertFalse(res["meets_target"])  # n < 30
        self.assertEqual(len(res["characteristics"]), 8)

    def test_time_study_reduction(self):
        self.auth(self.staff)
        for m, mins in (("manual", 20), ("manual", 10), ("system", 3), ("system", 3)):
            self.client.post("/api/staff/timestudy/", {"method": m, "task": "claim", "minutes": mins}, format="json")
        row = next(x for x in self.client.get("/api/staff/timestudy/").data["summary"] if x["task"] == "claim")
        self.assertEqual(row["manual_mean"], 15.0)
        self.assertEqual(row["reduction_pct"], 80.0)
