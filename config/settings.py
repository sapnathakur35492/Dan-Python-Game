"""
Django settings for AVA Training App (static UI only).
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.environ.get('DJANGO_SECRET_KEY', 'static-ui-only-change-in-production')

DEBUG = True

ALLOWED_HOSTS = ['*']

INSTALLED_APPS = [
    'django.contrib.auth',
    'django.contrib.contenttypes',
    'django.contrib.sessions',
    'django.contrib.messages',
    'django.contrib.staticfiles',
    'training',
]
CSRF_TRUSTED_ORIGINS = ['https://*.ngrok-free.dev'] 

MIDDLEWARE = [
    'django.middleware.security.SecurityMiddleware',
    'django.contrib.sessions.middleware.SessionMiddleware',
    'django.middleware.common.CommonMiddleware',
    'django.middleware.csrf.CsrfViewMiddleware',
    'django.contrib.auth.middleware.AuthenticationMiddleware',
    'django.contrib.messages.middleware.MessageMiddleware',
    'django.middleware.clickjacking.XFrameOptionsMiddleware',
]

ROOT_URLCONF = 'config.urls'

TEMPLATES = [
    {
        'BACKEND': 'django.template.backends.django.DjangoTemplates',
        'DIRS': [BASE_DIR / 'templates'],
        'APP_DIRS': False,
        'OPTIONS': {
            'context_processors': [
                'django.template.context_processors.debug',
                'django.template.context_processors.request',
                'django.contrib.auth.context_processors.auth',
                'django.contrib.messages.context_processors.messages',
            ],
        },
    },
]

WSGI_APPLICATION = 'config.wsgi.application'

DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.sqlite3',
        'NAME': BASE_DIR / 'db.sqlite3',
    }
}

LANGUAGE_CODE = 'en-us'
TIME_ZONE = 'UTC'
USE_I18N = True
USE_TZ = True

STATIC_URL = 'static/'
STATICFILES_DIRS = [BASE_DIR / 'static']
STATIC_ROOT = BASE_DIR / 'staticfiles'

DEFAULT_AUTO_FIELD = 'django.db.models.BigAutoField'

# Keep users signed in for 2 weeks by default (Remember access extends to 30 days)
SESSION_COOKIE_AGE = 60 * 60 * 24 * 14
SESSION_SAVE_EVERY_REQUEST = True

# ===== FREE START CHARACTERS =====
# Male: XSQUAD reduced (~17MB web file). Full 311MB kept as xsquad_male_full.glb backup.
# Female (testing): RDX AVA v2 rigged robot — same rigging path for movement tests.
FREE_CHARACTER_MALE = '/static/models/xsquad_male.glb'
FREE_CHARACTER_FEMALE = '/static/models/rdx_ava_female.glb'
FREE_CHARACTER_MALE_ID = 'xsquad_male'
FREE_CHARACTER_FEMALE_ID = 'rdx_ava_female'
FREE_CHARACTER_MALE_LABEL = 'XSQUAD'
FREE_CHARACTER_FEMALE_LABEL = 'RDX AVA'
# Legacy alias (defaults to male)
FREE_CHARACTER_MODEL = FREE_CHARACTER_MALE

# ===== FREE ROAMING (Story → ship explore / movement test) =====
# Swap FREE_ROAM_ENVIRONMENT to a client ship GLB when provided.
FREE_ROAM_ENVIRONMENT = ''  # e.g. '/static/models/environments/ship_corridor.glb'
FREE_ROAM_USE_PROCEDURAL_SHIP = True
# Animated locomotion rig (Dan RPG pack). XSQUAD/RDX preview meshes are currently
# unskinned — Free Roam uses this pack for Idle/Run/Sprint until skinned chars arrive.
FREE_ROAM_LOCOMOTION_MODEL = '/static/models/animations/rpg_unarmed.glb'

# NFT / wallet hook — client can inject IPFS/NFT GLB URLs into free roam later
NFT_MODEL_ALLOWED_HOSTS = ['ipfs.io', 'nftstorage.link', 'gateway.pinata.cloud', 'cloudflare-ipfs.com']

# ===== AVATURN CONFIGURATION (legacy — free character replaces scan for now) =====
AVATURN_API_KEY = os.environ.get('AVATURN_API_KEY', '')
AVATURN_SUBDOMAIN = os.environ.get('AVATURN_SUBDOMAIN', 'demo')  # e.g. 'yourapp'
