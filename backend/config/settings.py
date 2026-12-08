"""
FindMate - Django settings.

Configuration is read from environment variables or from an optional
backend/.env file (see .env.example). Defaults work out of the box for local
development with SQLite; set DB_ENGINE=postgres to use PostgreSQL.
"""
import os
from pathlib import Path

import dj_database_url

BASE_DIR = Path(__file__).resolve().parent.parent


def _load_dotenv():
    env_file = BASE_DIR / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


_load_dotenv()


def env(key, default=None):
    return os.environ.get(key, default)


SECRET_KEY = (
    env("SECRET_KEY", "dev-only-insecure-key-change-me")
    + env("SECRET_KEY_SUFFIX", "")
)
DEBUG = env("DEBUG", "1") == "1"
ALLOWED_HOSTS = [h.strip() for h in env("ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",") if h.strip()]

if not DEBUG:
    if SECRET_KEY == "dev-only-insecure-key-change-me" or len(SECRET_KEY) < 50:
        raise RuntimeError("Production requires a unique SECRET_KEY of at least 50 characters.")
    if env("DB_ENGINE", "sqlite") != "postgres":
        raise RuntimeError("Production requires DB_ENGINE=postgres.")
    if not ALLOWED_HOSTS or any(host in ("localhost", "127.0.0.1", "*") for host in ALLOWED_HOSTS):
        raise RuntimeError("Production ALLOWED_HOSTS must contain only the deployment hostnames.")

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "rest_framework.authtoken",
    "corsheaders",
    "django_filters",
    "accounts",
    "audit",
    "catalog",
    "claims",
    "evaluation",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"

if env("DB_ENGINE", "sqlite") == "postgres" and env("DATABASE_URL"):
    DATABASES = {
        "default": dj_database_url.config(
            default=env("DATABASE_URL"),
            conn_max_age=600,
        )
    }
elif env("DB_ENGINE", "sqlite") == "postgres":
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.postgresql",
            "NAME": env("DB_NAME", "findmate"),
            "USER": env("DB_USER", "postgres"),
            "PASSWORD": env("DB_PASSWORD", ""),
            "HOST": env("DB_HOST", "localhost"),
            "PORT": env("DB_PORT", "5432"),
        }
    }
else:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
        }
    }

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 8}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Manila"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.TokenAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_FILTER_BACKENDS": [
        "django_filters.rest_framework.DjangoFilterBackend",
        "rest_framework.filters.SearchFilter",
        "rest_framework.filters.OrderingFilter",
    ],
    "DEFAULT_PAGINATION_CLASS": "config.pagination.StandardPagination",
    "PAGE_SIZE": 12,
    "DEFAULT_THROTTLE_RATES": {"auth": env("AUTH_THROTTLE", "30/min")},
}

_frontend_host = env("FRONTEND_HOST")
_default_cors_origins = (
    f"https://{_frontend_host}"
    if _frontend_host
    else "http://localhost:3000,http://127.0.0.1:3000"
)
CORS_ALLOWED_ORIGINS = [
    o.strip() for o in env("CORS_ORIGINS", _default_cors_origins).split(",")
]
if not DEBUG and any("localhost" in origin or "127.0.0.1" in origin for origin in CORS_ALLOWED_ORIGINS):
    raise RuntimeError("Production CORS_ORIGINS must contain only the deployed frontend origin(s).")
if not DEBUG and any(not origin.startswith("https://") for origin in CORS_ALLOWED_ORIGINS):
    raise RuntimeError("Production CORS_ORIGINS must use HTTPS.")

if not DEBUG:
    MIDDLEWARE.insert(
        MIDDLEWARE.index("django.middleware.security.SecurityMiddleware") + 1,
        "whitenoise.middleware.WhiteNoiseMiddleware",
    )
    STORAGES = {
        "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
        "staticfiles": {
            "BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"
        },
    }
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = True
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = int(env("SECURE_HSTS_SECONDS", "31536000"))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True

EMAIL_BACKEND = env("EMAIL_BACKEND", "django.core.mail.backends.console.EmailBackend")
DEFAULT_FROM_EMAIL = env("DEFAULT_FROM_EMAIL", "FindMate OSAS <no-reply@findmate.local>")

# ---- FindMate business rules (see DOST proposal: retention & disposal audit) ----
RETENTION_DEFAULT_DAYS = int(env("RETENTION_DEFAULT_DAYS", "180"))   # institutional disposal limit
RETENTION_WARNING_DAYS = int(env("RETENTION_WARNING_DAYS", "14"))    # "due soon" window
CLAIM_PICKUP_DEADLINE_DAYS = int(env("CLAIM_PICKUP_DEADLINE_DAYS", "7"))
OFFICE_OPEN_HOUR = int(env("OFFICE_OPEN_HOUR", "8"))
OFFICE_CLOSE_HOUR = int(env("OFFICE_CLOSE_HOUR", "17"))
EVALUATION_TARGET_RESPONDENTS = 30   # n = 30 respondents (Form 2B-1)
EVALUATION_TARGET_MEAN = 4.20        # >= 4.20 score (Form 2B-1)
