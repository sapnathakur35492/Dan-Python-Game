import os
import django
from django.test import Client
from django.contrib.auth.models import User
import json

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from training.models import RobotProfile

def run_checks():
    print("--- STARTING DOUBLE-CHECK TESTS ---")
    c = Client()
    
    # Clean up test user
    User.objects.filter(username='doublecheck_user').delete()
    
    # 1. Create a fresh user
    user = User.objects.create_user(username='doublecheck_user', password='Password123!')
    c.login(username='doublecheck_user', password='Password123!')
    
    # 2. Test avatar creation access (should be allowed since not initialized)
    response = c.get('/character/create/')
    if response.status_code == 200:
        print("[PASS] User without avatar CAN access the creation page.")
    else:
        print(f"[FAIL] Unexpected status code: {response.status_code}")
        
    # 3. Test saving avatar from Avaturn postMessage (simulating the JS fetch call)
    test_avatar_url = "https://example.com/avatar_test.glb"
    post_data = json.dumps({'avatar_url': test_avatar_url})
    response = c.post('/api/save-avatar/', data=post_data, content_type='application/json')
    if response.status_code == 200:
        profile = RobotProfile.objects.get(user=user)
        if profile.avatar_url == test_avatar_url:
            print("[PASS] Avatar URL successfully pulled into the AVA profile database.")
        else:
            print("[FAIL] Avatar URL did not save to profile.")
    else:
        print(f"[FAIL] API save-avatar returned {response.status_code}")
        
    # 4. Initialize the profile (simulating Step 4 confirm)
    post_data = json.dumps({
        'name': 'TEST_PRIME',
        'appearance': {
            'traits': {
                'health': 10, 'attack': 10, 'long_attack': 10, 'defense': 10, 'energy': 10, 'stamina': 10,
                'resistance': 10, 'speed': 10, 'accuracy': 10, 'intellect': 5, 'stealth': 5
            }
        }
    })
    response = c.post('/api/save-character/', data=post_data, content_type='application/json')
    if response.status_code == 200:
        profile.refresh_from_db()
        if profile.is_initialized:
            print("[PASS] Profile successfully initialized with 100-point traits.")
        else:
            print("[FAIL] Profile was not marked as initialized.")
    else:
        print(f"[FAIL] API save-character returned {response.status_code} - {response.content}")
        
    # 5. Test "One free avatar per account" (should redirect)
    response = c.get('/character/create/')
    if response.status_code == 302 and '/character/select/' in response.url:
        print("[PASS] One free avatar policy works. Initialized user is blocked from creation page.")
    else:
        print(f"[FAIL] Expected 302 redirect to character_select, got {response.status_code} redirecting to {getattr(response, 'url', 'None')}")

    print("--- ALL TESTS COMPLETED ---")

if __name__ == '__main__':
    run_checks()
