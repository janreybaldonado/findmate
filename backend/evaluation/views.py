import csv
from collections import defaultdict
from statistics import mean

from django.conf import settings
from django.http import HttpResponse
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import CanReview, IsOsas
from audit.utils import log_action

from . import instrument as ins
from .models import PilotLogEntry, SurveyResponse, TimeStudySample


class InstrumentView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        return Response({
            "scale": [{"value": v, "label": l} for v, l in ins.SCALE],
            "respondent_types": [{"value": v, "label": l} for v, l in ins.RESPONDENT_TYPES],
            "characteristics": [
                {"key": k, "name": n, "items": [{"code": c, "text": t} for c, t in items]}
                for k, n, items in ins.CHARACTERISTICS
            ],
            "target": {"respondents": settings.EVALUATION_TARGET_RESPONDENTS, "mean": settings.EVALUATION_TARGET_MEAN},
        })


class SubmitView(APIView):
    permission_classes = [IsAuthenticated]

    ROLE_RESPONDENT_TYPE = {
        "student": "student",
        "faculty": "faculty",
        "staff": "osas",
        "security": "security",
        "admin": "it_expert",
    }

    def post(self, request):
        if SurveyResponse.objects.filter(respondent=request.user).exists():
            raise ValidationError("You have already submitted the evaluation. Thank you!")
        rtype = request.data.get("respondent_type")
        if rtype not in dict(ins.RESPONDENT_TYPES):
            raise ValidationError({"respondent_type": "Choose who you are answering as."})
        expected_type = self.ROLE_RESPONDENT_TYPE.get(request.user.role)
        if rtype != expected_type:
            raise ValidationError({"respondent_type": "Your respondent type must match your account role."})
        answers = request.data.get("answers") or {}
        clean, missing = {}, []
        for code in ins.all_item_codes():
            try:
                v = int(answers.get(code))
            except (TypeError, ValueError):
                missing.append(code)
                continue
            if v < 1 or v > 5:
                raise ValidationError({"answers": f"Rating for {code} must be 1-5."})
            clean[code] = v
        if missing:
            raise ValidationError({"answers": f"Please answer every statement ({len(missing)} left)."})
        resp = SurveyResponse.objects.create(
            respondent=request.user, respondent_type=rtype, answers=clean, comments=(request.data.get("comments") or "")[:2000]
        )
        log_action(request, "evaluation.submit", resp, respondent_type=rtype)
        return Response({"detail": "Thank you! Your evaluation was recorded."}, status=status.HTTP_201_CREATED)


class MyStatusView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"submitted": SurveyResponse.objects.filter(respondent=request.user).exists()})


def _results():
    responses = list(SurveyResponse.objects.all())
    n = len(responses)
    per_item = defaultdict(list)
    per_type = defaultdict(list)
    for r in responses:
        for code, v in r.answers.items():
            per_item[code].append(v)
        per_type[r.respondent_type].append(mean(r.answers.values()))
    chars, overall_vals = [], []
    for key, name, items in ins.CHARACTERISTICS:
        rows = []
        for code, text in items:
            vals = per_item.get(code, [])
            rows.append({"code": code, "text": text, "mean": round(mean(vals), 2) if vals else None})
            overall_vals.extend(vals)
        means = [r["mean"] for r in rows if r["mean"] is not None]
        m = round(mean(means), 2) if means else None
        chars.append({"key": key, "name": name, "mean": m, "interpretation": ins.interpret(m), "items": rows})
    overall = round(mean(overall_vals), 2) if overall_vals else None
    labels = dict(ins.RESPONDENT_TYPES)
    return {
        "respondents": n,
        "target_respondents": settings.EVALUATION_TARGET_RESPONDENTS,
        "target_mean": settings.EVALUATION_TARGET_MEAN,
        "overall_mean": overall,
        "overall_interpretation": ins.interpret(overall),
        "meets_target": bool(overall is not None and overall >= settings.EVALUATION_TARGET_MEAN and n >= settings.EVALUATION_TARGET_RESPONDENTS),
        "characteristics": chars,
        "by_respondent_type": [
            {"type": labels.get(t, t), "n": len(v), "mean": round(mean(v), 2)} for t, v in per_type.items()
        ],
        "comments": [r.comments for r in responses if r.comments][:50],
    }


class ResultsView(APIView):
    permission_classes = [CanReview]

    def get(self, request):
        return Response(_results())


class ResultsCsvView(APIView):
    permission_classes = [CanReview]

    def get(self, request):
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="findmate_iso25010_responses.csv"'
        codes = ins.all_item_codes()
        w = csv.writer(response)
        w.writerow(["Submitted", "Respondent type"] + codes + ["Mean", "Comments"])
        for r in SurveyResponse.objects.order_by("created_at"):
            vals = [r.answers.get(c, "") for c in codes]
            w.writerow([r.created_at.date(), r.respondent_type] + vals + [round(mean(r.answers.values()), 2), r.comments])
        return response


# ---- time study ----------------------------------------------------------------
class TimeStudySerializer(serializers.ModelSerializer):
    class Meta:
        model = TimeStudySample
        fields = ["id", "method", "task", "minutes", "notes", "created_at"]
        read_only_fields = ["id", "created_at"]

    def validate_minutes(self, v):
        if v <= 0 or v > 100000:
            raise serializers.ValidationError("Enter a positive number of minutes.")
        return v


class TimeStudyViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.DestroyModelMixin, viewsets.GenericViewSet):
    permission_classes = [CanReview]
    serializer_class = TimeStudySerializer
    queryset = TimeStudySample.objects.all()
    pagination_class = None

    def perform_create(self, serializer):
        s = serializer.save(recorded_by=self.request.user)
        log_action(self.request, "timestudy.add", s, method=s.method, task=s.task, minutes=str(s.minutes))

    def perform_destroy(self, instance):
        log_action(self.request, "timestudy.delete", instance)
        instance.delete()

    def list(self, request, *args, **kwargs):
        samples = list(self.get_queryset())
        groups = defaultdict(lambda: defaultdict(list))
        for s in samples:
            groups[s.task][s.method].append(float(s.minutes))
        summary = []
        for task, label in TimeStudySample.Task.choices:
            man, sysm = groups[task].get("manual", []), groups[task].get("system", [])
            mm = round(mean(man), 2) if man else None
            sm = round(mean(sysm), 2) if sysm else None
            summary.append({
                "task": task, "label": label, "manual_mean": mm, "manual_n": len(man),
                "system_mean": sm, "system_n": len(sysm),
                "reduction_pct": round((mm - sm) / mm * 100, 1) if mm and sm is not None else None,
            })
        return Response({"summary": summary, "samples": TimeStudySerializer(samples[:100], many=True).data})


# ---- pilot log -----------------------------------------------------------------
class PilotLogSerializer(serializers.ModelSerializer):
    logged_by_name = serializers.CharField(source="logged_by.display_name", read_only=True, default="")
    kind_label = serializers.CharField(source="get_kind_display", read_only=True)

    class Meta:
        model = PilotLogEntry
        fields = ["id", "date", "kind", "kind_label", "severity", "description", "status", "logged_by_name", "created_at"]
        read_only_fields = ["id", "created_at"]


class PilotLogViewSet(mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, viewsets.GenericViewSet):
    """Any OSAS user may log observations; only reviewers may change status."""

    permission_classes = [IsOsas]
    serializer_class = PilotLogSerializer
    queryset = PilotLogEntry.objects.select_related("logged_by")
    http_method_names = ["get", "post", "patch", "head", "options"]

    def perform_create(self, serializer):
        e = serializer.save(logged_by=self.request.user)
        log_action(self.request, "pilotlog.add", e, kind=e.kind, severity=e.severity)

    def partial_update(self, request, *args, **kwargs):
        if not request.user.can_review:
            raise ValidationError("Only OSAS staff / admins can update the status of a log entry.")
        return super().partial_update(request, *args, **kwargs)
