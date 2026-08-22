"""
Training app URLs — static pages only.
"""
from django.urls import path
from . import views

app_name = 'training'

urlpatterns = [
    path('', views.SplashView.as_view(), name='splash'),
    path('home/', views.HomeView.as_view(), name='home'),
    path('login/', views.LoginView.as_view(), name='login'),
    path('register/', views.RegisterView.as_view(), name='register'),
    path('settings/', views.SettingsView.as_view(), name='settings'),
    path('character/', views.CharacterTrainingView.as_view(), name='character_training'),
    path('character/create/', views.CharacterCreateView.as_view(), name='character_create'),
    path('character/select/', views.CharacterSelectView.as_view(), name='character_select'),
    path('character/import/', views.CharacterImportView.as_view(), name='character_import'),
    path('leaderboard/', views.LeaderboardView.as_view(), name='leaderboard'),
    path('arena/', views.ArenaView.as_view(), name='arena'),
    path('arena/play/', views.ArenaPlayView.as_view(), name='arena_play'),
    path('arena/loading/', views.TrainingLoadingView.as_view(), name='training_loading'),
    path('arena/map/', views.ArenaMapView.as_view(), name='arena_map'),
    path('arena/reference/', views.ArenaReferenceView.as_view(), name='arena_reference'),
    path('charge/', views.ChargeView.as_view(), name='charge'),
    path('tutorial/', views.TutorialView.as_view(), name='tutorial'),
    path('story/', views.StoryView.as_view(), name='story'),
    path('story/free-roaming/', views.FreeRoamingView.as_view(), name='free_roaming'),
    path('logout/', views.LogoutView.as_view(), name='logout'),
    
    # API endpoints
    path('api/avaturn-session/', views.AvaturnSessionAPI.as_view(), name='api_avaturn_session'),
    path('api/save-character/', views.SaveCharacterAPI.as_view(), name='api_save_character'),
    path('api/save-avatar/', views.SaveAvatarAPI.as_view(), name='api_save_avatar'),
    path('api/get-avatar/', views.GetAvatarAPI.as_view(), name='api_get_avatar'),
    path('api/update-stats/', views.UpdateStatsAPI.as_view(), name='api_update_stats'),
    path('api/purchase/', views.PurchaseAPI.as_view(), name='api_purchase'),
    path('api/import-avatar/', views.ImportAvatarAPI.as_view(), name='api_import_avatar'),
    path('api/xaman/signin/', views.XamanSignInAPI.as_view(), name='api_xaman_signin'),
    path('api/xaman/payload/<str:uuid>/', views.XamanPayloadAPI.as_view(), name='api_xaman_payload'),
    path('api/xrpl-nfts/', views.XrplNftsAPI.as_view(), name='api_xrpl_nfts'),
]
