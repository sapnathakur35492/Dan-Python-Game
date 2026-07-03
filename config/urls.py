"""
URL configuration for AVA Training App.
"""
from django.urls import path, include

urlpatterns = [
    path('', include('training.urls')),
]
