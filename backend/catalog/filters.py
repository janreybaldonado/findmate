import django_filters
from django.db.models import Q

from .models import Item


class PublicItemFilter(django_filters.FilterSet):
    """Public search. Only searches fields that are safe to expose; sensitive categories are
    matched only by public category/title/description fields."""

    q = django_filters.CharFilter(method="filter_q")
    category = django_filters.CharFilter(field_name="category__slug")
    date_from = django_filters.DateFilter(field_name="date_found", lookup_expr="gte")
    date_to = django_filters.DateFilter(field_name="date_found", lookup_expr="lte")

    class Meta:
        model = Item
        fields = []

    def filter_q(self, qs, name, value):
        for term in value.split():
            qs = qs.filter(
                Q(category__name__icontains=term)
                | (
                    Q(category__is_sensitive=False)
                    & (Q(title__icontains=term) | Q(description__icontains=term))
                )
            )
        return qs


class StaffItemFilter(django_filters.FilterSet):
    category = django_filters.NumberFilter(field_name="category_id")
    location = django_filters.NumberFilter(field_name="location_found_id")
    date_from = django_filters.DateFilter(field_name="date_found", lookup_expr="gte")
    date_to = django_filters.DateFilter(field_name="date_found", lookup_expr="lte")

    class Meta:
        model = Item
        fields = ["status"]
