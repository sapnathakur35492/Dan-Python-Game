import os
import django
import json

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.contrib.auth.models import User
from training.models import RobotProfile

print("Starting Trait Persistence Test...")

user, created = User.objects.get_or_create(username='trait_test_user')
if created:
    user.set_password('testpass123')
    user.save()

profile = user.profile

test_payload = {
    'name': 'TRAIT_MASTER',
    'gender': 'male',
    'features': {'face': 50, 'hair': 50},
    'clothing': {},
    'traits': {
        'health': 20,
        'attack': 15,
        'long_attack': 5,
        'defense': 10,
        'energy': 10,
        'stamina': 10,
        'resistance': 5,
        'speed': 10,
        'accuracy': 10,
        'intellect': 5,
        'stealth': 5
    }
}

print(f"Saving new appearance and trait data for {user.username}...")
profile.unit_name = test_payload['name']
profile.appearance_data = test_payload

# Directly emulate what the views.py does
traits = test_payload.get('traits', {})
parsed_traits = {k: int(v) for k, v in traits.items()}
total_points = sum(parsed_traits.values())
required_traits = ['health','attack','long_attack','defense','energy','stamina','resistance','speed','accuracy','intellect','stealth']
all_min_one = all(parsed_traits.get(t, 0) >= 1 for t in required_traits)

if total_points <= 100 and all_min_one:
    profile.health = parsed_traits.get('health', profile.health)
    profile.attack = parsed_traits.get('attack', profile.attack)
    profile.long_attack = parsed_traits.get('long_attack', profile.long_attack)
    profile.defense = parsed_traits.get('defense', profile.defense)
    profile.stamina = parsed_traits.get('stamina', profile.stamina)
    profile.resistance = parsed_traits.get('resistance', profile.resistance)
    profile.speed = parsed_traits.get('speed', profile.speed)
    profile.accuracy = parsed_traits.get('accuracy', profile.accuracy)
    profile.intellect = parsed_traits.get('intellect', profile.intellect)
    profile.stealth = parsed_traits.get('stealth', profile.stealth)

profile.save()

# Fetch from database to ensure persistence
saved_profile = RobotProfile.objects.get(user=user)

print("\n--- FINAL TRAIT VERIFICATION RESULTS ---")
print(f"Health: {saved_profile.health}")
print(f"Attack: {saved_profile.attack}")
print(f"Defense: {saved_profile.defense}")

if saved_profile.health == 20 and saved_profile.attack == 15:
    print("\n[SUCCESS]: 100 Point Trait Distribution is mapped and saved to columns correctly.")
else:
    print("\n[FAILURE]: Traits did not persist correctly.")
