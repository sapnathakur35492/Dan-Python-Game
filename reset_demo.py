import os, django
os.environ['DJANGO_SETTINGS_MODULE'] = 'config.settings'
django.setup()
from django.contrib.auth.models import User

# Reset Sapna_Python password
try:
    u = User.objects.get(username='Sapna_Python')
    u.set_password('sapna_python')
    u.save()
    p = u.profile
    p.is_initialized = False
    p.avatar_url = ''
    p.health = 100
    p.attack = 75
    p.defense = 60
    p.energy = 80
    p.stamina = 90
    p.resistance = 50
    p.speed = 50
    p.accuracy = 50
    p.intellect = 50
    p.stealth = 50
    p.save()
    print(f"OK: {u.username} password reset to 'sapna_python', profile reset for fresh demo")
except User.DoesNotExist:
    print("Sapna_Python not found")

# Also reset client_demo
try:
    u2 = User.objects.get(username='client_demo')
    p2 = u2.profile
    p2.is_initialized = False
    p2.avatar_url = ''
    p2.health = 100
    p2.attack = 75
    p2.defense = 60
    p2.energy = 80
    p2.stamina = 90
    p2.resistance = 50
    p2.speed = 50
    p2.accuracy = 50
    p2.intellect = 50
    p2.stealth = 50
    p2.save()
    print(f"OK: {u2.username} profile reset for fresh demo")
except User.DoesNotExist:
    print("client_demo not found")

print("Done!")
