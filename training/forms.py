from django import forms
from django.contrib.auth import authenticate
from django.contrib.auth.models import User
from django.contrib.auth.forms import UserCreationForm


class UserRegisterForm(UserCreationForm):
    first_name = forms.CharField(max_length=30, required=True, label="First Name")
    last_name = forms.CharField(max_length=30, required=True, label="Last Name")
    email = forms.EmailField(required=True, label="Email Address")

    class Meta:
        model = User
        fields = ['username', 'first_name', 'last_name', 'email']

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for name, field in self.fields.items():
            field.widget.attrs.update(
                {
                    'class': 'cyber-input-lg',
                    'placeholder': field.label,
                }
            )

    def save(self, commit=True):
        user = super().save(commit=False)
        user.email = self.cleaned_data["email"]
        user.first_name = self.cleaned_data["first_name"]
        user.last_name = self.cleaned_data["last_name"]
        if commit:
            user.save()
        return user

    def clean_email(self):
        email = self.cleaned_data.get('email')
        if email and User.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError("An account with this email already exists.")
        return email

    def clean_username(self):
        username = self.cleaned_data.get('username')
        if username and len(username) < 3:
            raise forms.ValidationError("Username must be at least 3 characters long.")
        return username


class UserLoginForm(forms.Form):
    username = forms.CharField(label="Username or Email")
    password = forms.CharField(widget=forms.PasswordInput, label="Password")

    error_messages = {
        'invalid_login': "Invalid username/email or password. Please verify your access codes.",
        'inactive': "This account is inactive.",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        for field in self.fields.values():
            field.widget.attrs.update(
                {
                    'class': 'cyber-input',
                    'placeholder': field.label,
                }
            )
        self._user = None

    def clean(self):
        cleaned_data = super().clean()
        login_id = (cleaned_data.get('username') or '').strip()
        password = cleaned_data.get('password')

        if login_id and password:
            user = authenticate(username=login_id, password=password)
            # Allow login with email if username auth failed
            if user is None and '@' in login_id:
                try:
                    matched = User.objects.get(email__iexact=login_id)
                    user = authenticate(username=matched.username, password=password)
                except User.DoesNotExist:
                    user = None
                except User.MultipleObjectsReturned:
                    matched = User.objects.filter(email__iexact=login_id).order_by('id').first()
                    user = authenticate(username=matched.username, password=password) if matched else None
            if user is None:
                # Case-insensitive username fallback
                matched = User.objects.filter(username__iexact=login_id).first()
                if matched:
                    user = authenticate(username=matched.username, password=password)
            if user is None:
                raise forms.ValidationError(self.error_messages['invalid_login'])
            if not user.is_active:
                raise forms.ValidationError(self.error_messages['inactive'])
            self._user = user
            cleaned_data['username'] = login_id

        return cleaned_data

    def get_user(self):
        return self._user
