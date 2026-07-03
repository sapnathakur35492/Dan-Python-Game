import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()
from django.contrib.auth.models import User
from training.models import RobotProfile

for u in User.objects.all():
    try:
        p = u.profile
        av = p.avatar_url[:60] if p.avatar_url else "NONE"
        print(f"{u.username:20s} | init={p.is_initialized} | hp={p.health} | atk={p.attack} | def={p.defense} | avatar={av}")
    except:
        print(f"{u.username:20s} | NO PROFILE")
