from django.contrib.auth import authenticate
from django.db.models import Q
from rest_framework import generics, mixins, status, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from audit.utils import log_action

from .models import User
from .permissions import IsSystemAdmin
from .serializers import AdminUserSerializer, LoginSerializer, RegisterSerializer, UserSerializer


def _auth_payload(user):
    token, _ = Token.objects.get_or_create(user=user)
    return {"token": token.key, "user": UserSerializer(user).data}


class RegisterView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        ser = RegisterSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        user = ser.save()
        log_action(request, "auth.register", user, user=user, role=user.role)
        return Response(_auth_payload(user), status=status.HTTP_201_CREATED)


class LoginView(APIView):
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        ser = LoginSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        ident = ser.validated_data["identifier"].strip()
        candidate = User.objects.filter(Q(email__iexact=ident) | Q(username__iexact=ident)).first()
        user = authenticate(request, username=candidate.username, password=ser.validated_data["password"]) if candidate else None
        if user is None or not user.is_active:
            log_action(request, "auth.login_failed", None, identifier=ident[:80])
            return Response({"detail": "Invalid email/username or password."}, status=status.HTTP_400_BAD_REQUEST)
        log_action(request, "auth.login", user, user=user)
        return Response(_auth_payload(user))


class LogoutView(APIView):
    def post(self, request):
        Token.objects.filter(user=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class MeView(generics.RetrieveUpdateAPIView):
    permission_classes = [IsAuthenticated]
    serializer_class = UserSerializer

    def get_object(self):
        return self.request.user


class UserAdminViewSet(
    mixins.ListModelMixin, mixins.CreateModelMixin, mixins.UpdateModelMixin, mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """System admin: create OSAS staff / security accounts, enable or disable users."""

    permission_classes = [IsSystemAdmin]
    serializer_class = AdminUserSerializer
    queryset = User.objects.all().order_by("-date_joined")
    search_fields = ["email", "first_name", "last_name", "id_number"]
    filterset_fields = ["role", "is_active"]

    def perform_create(self, serializer):
        user = serializer.save()
        log_action(self.request, "user.create", user, role=user.role)

    def perform_update(self, serializer):
        user = serializer.save()
        log_action(self.request, "user.update", user, fields=sorted(serializer.validated_data.keys()))
