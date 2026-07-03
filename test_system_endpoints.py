import os
import django
from django.test import RequestFactory
from django.contrib.auth.models import User

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from training.models import RobotProfile
from training.views import LeaderboardView, HomeView, ArenaView

def run_system_audit():
    print("==================================================")
    print("        AVA TRAINING SYSTEM AUDIT & TEST          ")
    print("==================================================")

    # 1. Test user creation & dynamic rank calculation
    print("\n[STEP 1] Auditing dynamic rank calculation (@property get_rank)...")
    
    # Clean old test users
    User.objects.filter(username__startswith='audit_user_').delete()
    
    users = []
    profiles = []
    # Create 5 users with varying EXP values
    exp_values = [150, 450, 300, 300, 50]  # two ties at 300 EXP
    for i, exp in enumerate(exp_values):
        user = User.objects.create_user(username=f'audit_user_{i+1}', password='Password123!')
        profile = user.profile
        profile.exp = exp
        profile.save()
        users.append(user)
        profiles.append(profile)

    # Refresh profiles and check ranks
    # Rank order should be:
    # 450 EXP -> Rank 1 (audit_user_2)
    # 300 EXP -> Rank 2 (audit_user_3, lower id)
    # 300 EXP -> Rank 3 (audit_user_4, higher id)
    # 150 EXP -> Rank 4 (audit_user_1)
    # 50 EXP  -> Rank 5 (audit_user_5)
    
    expected_ranks = {
        'audit_user_2': '01',
        'audit_user_3': '02',
        'audit_user_4': '03',
        'audit_user_1': '04',
        'audit_user_5': '05',
    }
    
    success = True
    for user in users:
        profile = RobotProfile.objects.get(user=user)
        calculated_rank = profile.get_rank
        expected_rank = expected_ranks[user.username]
        print(f"User: {user.username} | EXP: {profile.exp} | Calculated Rank: {calculated_rank} | Expected: {expected_rank}")
        if calculated_rank != expected_rank:
            success = False
            
    if success:
        print("[SUCCESS] Dynamic rank calculations and ties are deterministically resolved 100% correctly!")
    else:
        print("[FAILURE] Ranking algorithm mismatch!")

    # 2. Test Home Page template compile and custom branding titles
    print("\n[STEP 2] Auditing Home Page titles ('AVATAR TRAINING' & 'AVATAR CREATE')...")
    factory = RequestFactory()
    request = factory.get('/home/')
    request.user = users[0]
    
    # Render view context
    home_view = HomeView.as_view()
    response = home_view(request)
    response.render()
    content = response.content.decode('utf-8')
    
    if "AVATAR TRAINING" in content and "AVATAR CREATE" in content:
        print("[SUCCESS] Home page successfully features 'AVATAR TRAINING' and 'AVATAR CREATE'!")
    else:
        print("[FAILURE] Card titles on Home page are incorrect!")
        if "SIMULATION CHAMBER" in content:
            print("  - Found legacy 'SIMULATION CHAMBER'")
        if "AVATAR FORGE" in content:
            print("  - Found legacy 'AVATAR FORGE'")

    # 3. Test Leaderboard template compile and ranking output
    print("\n[STEP 3] Auditing Leaderboard high-density layout & user rendering...")
    request = factory.get('/leaderboard/')
    request.user = users[4]  # audit_user_5 (Rank 5, lowest exp)
    
    lb_view = LeaderboardView.as_view()
    response = lb_view(request)
    response.render()
    content = response.content.decode('utf-8')
    
    # Verify exact rank headers and dynamic ranks display
    if "#01" in content and "#02" in content and "#03" in content:
        print("[SUCCESS] Leaderboard shows top ranks formatted correctly.")
    else:
        print("[WARNING] Format padded rankings not found in leaderboard content.")
        
    if "audit_user_5" in content.lower():
        print("[SUCCESS] User outside of top players list is beautifully appended at bottom.")
    else:
        print("[FAILURE] Logged-in user outside of top list not rendered!")

    # 4. Test Arena view and stat ordering
    print("\n[STEP 4] Auditing Arena stat ordering (HEALTH top, STAMINA bottom)...")
    request = factory.get('/arena/')
    request.user = users[0]
    
    arena_view = ArenaView.as_view()
    response = arena_view(request)
    response.render()
    content = response.content.decode('utf-8')
    
    # Locate index order in the active-stats-top section
    # Order must be HEALTH, then RESISTANCE, then STAMINA
    health_idx = content.find('HEALTH')
    resistance_idx = content.find('RESISTANCE')
    stamina_idx = content.find('STAMINA')
    
    if health_idx != -1 and resistance_idx != -1 and stamina_idx != -1:
        if health_idx < resistance_idx < stamina_idx:
            print("[SUCCESS] Arena stat bars are 100% ordered correctly: HEALTH -> RESISTANCE -> STAMINA!")
        else:
            print("[FAILURE] Arena stats are ordered incorrectly!")
            print(f"  Indexes found: HEALTH ({health_idx}), RESISTANCE ({resistance_idx}), STAMINA ({stamina_idx})")
    else:
        print("[FAILURE] Stat labels not found in Arena template content!")

    # Clean up test database
    User.objects.filter(username__startswith='audit_user_').delete()
    print("\n==================================================")
    print("        ALL AUDITS AND SYSTEM TESTS COMPLETE      ")
    print("==================================================")

if __name__ == '__main__':
    run_system_audit()
