from django.db import models
from django.contrib.auth.models import User
from django.db.models.signals import post_save
from django.dispatch import receiver

class RobotProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    level = models.PositiveIntegerField(default=1)
    exp = models.PositiveIntegerField(default=0)
    
    # Stats (0-100)
    health = models.PositiveIntegerField(default=100)
    attack = models.PositiveIntegerField(default=75)
    long_attack = models.PositiveIntegerField(default=50)
    defense = models.PositiveIntegerField(default=60)
    energy = models.PositiveIntegerField(default=80)
    stamina = models.PositiveIntegerField(default=90)
    resistance = models.PositiveIntegerField(default=50)
    speed = models.PositiveIntegerField(default=50)
    accuracy = models.PositiveIntegerField(default=50)
    intellect = models.PositiveIntegerField(default=50)
    stealth = models.PositiveIntegerField(default=50)
    
    # Currency
    tokens = models.DecimalField(max_digits=12, decimal_places=2, default=500.00) # Give some starting tokens
    
    # Unit Data
    unit_name = models.CharField(max_length=100, default='AVA-01 PRIME')
    appearance_data = models.JSONField(default=dict, blank=True)
    avatar_url = models.URLField(max_length=500, blank=True, default='')
    avatar_id = models.CharField(max_length=200, blank=True, default='')
    avaturn_user_id = models.CharField(max_length=200, blank=True, default='')
    avatar_gender = models.CharField(max_length=20, blank=True, default='')
    is_initialized = models.BooleanField(default=False)

    @property
    def traits_locked(self):
        return self.is_initialized

    @property
    def get_rank(self):
        # Calculate rank dynamically based on exp order
        count = RobotProfile.objects.filter(exp__gt=self.exp).count()
        ties = RobotProfile.objects.filter(exp=self.exp, id__lt=self.id).count()
        rank_num = count + ties + 1
        if rank_num < 10:
            return f"0{rank_num}"
        return str(rank_num)

    def __str__(self):
        return f"{self.user.username}'s Profile"

@receiver(post_save, sender=User)
def create_user_profile(sender, instance, created, **kwargs):
    if created:
        RobotProfile.objects.create(user=instance)

@receiver(post_save, sender=User)
def save_user_profile(sender, instance, **kwargs):
    if not hasattr(instance, 'profile'):
        RobotProfile.objects.create(user=instance)
    instance.profile.save()

class ArenaSector(models.Model):
    name = models.CharField(max_length=50)
    description = models.TextField()
    min_level = models.PositiveIntegerField(default=1)
    activity_level = models.CharField(max_length=20, choices=[
        ('LOW', 'Low'),
        ('MEDIUM', 'Medium'),
        ('HIGH', 'High')
    ], default='MEDIUM')
    pos_x = models.IntegerField() # Percentage for map positioning
    pos_y = models.IntegerField()

    def __str__(self):
        return self.name
