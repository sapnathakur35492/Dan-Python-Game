from django.views.generic import TemplateView, View
from django.shortcuts import render, redirect
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.mixins import LoginRequiredMixin
from django.contrib import messages
from .forms import UserRegisterForm, UserLoginForm

from .models import RobotProfile, ArenaSector

from django.http import JsonResponse
from django.urls import reverse
from pathlib import Path
import json
import re
import urllib.request
import urllib.error
from django.views.decorators.csrf import csrf_exempt
from django.utils.decorators import method_decorator

class SplashView(TemplateView):
    template_name = 'splash.html'

class HomeView(LoginRequiredMixin, TemplateView):
    template_name = 'home.html'
    login_url = 'training:login'

    def dispatch(self, request, *args, **kwargs):
        if request.user.is_authenticated:
            profile, created = RobotProfile.objects.get_or_create(user=request.user)
            if not profile.is_initialized:
                return redirect('training:character_create')
        return super().dispatch(request, *args, **kwargs)

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context['profile'] = self.request.user.profile
        return context

class LoginView(View):
    def get(self, request):
        if request.user.is_authenticated:
            return redirect('training:home')
        form = UserLoginForm()
        return render(request, 'login.html', {'form': form})

    def post(self, request):
        form = UserLoginForm(request.POST)
        if form.is_valid():
            user = form.get_user()
            login(request, user)
            # Persist session when "Remember access" is checked
            if request.POST.get('remember_me'):
                request.session.set_expiry(60 * 60 * 24 * 30)  # 30 days
            else:
                request.session.set_expiry(0)  # expire on browser close
            return redirect('training:home')
        return render(request, 'login.html', {'form': form})

class RegisterView(View):
    def get(self, request):
        if request.user.is_authenticated:
            return redirect('training:home')
        form = UserRegisterForm()
        return render(request, 'register.html', {'form': form})

    def post(self, request):
        form = UserRegisterForm(request.POST)
        if form.is_valid():
            user = form.save()
            login(request, user)
            messages.success(request, f'Account created successfully! Welcome {user.username}.')
            return redirect('training:home')
        return render(request, 'register.html', {'form': form})

class SettingsView(LoginRequiredMixin, View):
    login_url = 'training:login'

    def get(self, request):
        return render(request, 'settings.html', {'user': request.user})

    def post(self, request):
        first_name = request.POST.get('first_name', '').strip()
        last_name = request.POST.get('last_name', '').strip()
        email = request.POST.get('email', '').strip()

        user = request.user
        if first_name:
            user.first_name = first_name
        if last_name:
            user.last_name = last_name
        if email:
            user.email = email
        user.save()

        # Check for Ajax/Fetch requests
        if request.headers.get('x-requested-with') == 'XMLHttpRequest' or 'application/json' in request.headers.get('Accept', ''):
            return JsonResponse({'status': 'success', 'message': 'Profile updated successfully'})

        messages.success(request, 'Profile updated successfully.')
        return redirect('training:settings')

class CharacterTrainingView(LoginRequiredMixin, TemplateView):
    template_name = 'character_training.html'
    login_url = 'training:login'
    
    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context['profile'] = self.request.user.profile
        return context

class CharacterCreateView(LoginRequiredMixin, TemplateView):
    template_name = 'character_create.html'
    login_url = 'training:login'

    def dispatch(self, request, *args, **kwargs):
        if request.user.is_authenticated and request.user.profile.is_initialized:
             return redirect('training:character_select')
        return super().dispatch(request, *args, **kwargs)

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        from django.conf import settings
        context['avaturn_subdomain'] = getattr(settings, 'AVATURN_SUBDOMAIN', 'demo')
        context['avaturn_api_available'] = bool(getattr(settings, 'AVATURN_API_KEY', ''))
        male_model = getattr(settings, 'FREE_CHARACTER_MALE', '/static/models/xsquad_male.glb')
        female_model = getattr(settings, 'FREE_CHARACTER_FEMALE', '/static/models/rdx_ava_female.glb')
        from pathlib import Path
        def _static_model_exists(url_path):
            # '/static/models/foo.glb' → BASE_DIR/static/models/foo.glb
            rel = (url_path or '').lstrip('/')
            if rel.startswith('static/'):
                rel = rel[len('static/'):]
            return (Path(settings.BASE_DIR) / 'static' / rel).is_file()
        female_ready = _static_model_exists(female_model)
        context['free_character_male'] = male_model
        context['free_character_female'] = female_model
        context['free_character_female_ready'] = female_ready
        context['free_character_male_label'] = getattr(settings, 'FREE_CHARACTER_MALE_LABEL', 'XSQUAD')
        context['free_character_female_label'] = getattr(settings, 'FREE_CHARACTER_FEMALE_LABEL', 'RDX AVA')
        context['free_character_model'] = male_model  # legacy
        # Pass existing avatar URL — filter out dead Ready Player Me URLs (shut down Jan 2026)
        profile = self.request.user.profile
        avatar_url = profile.avatar_url or ''
        if avatar_url and ('readyplayer' in avatar_url or 'rpm' in avatar_url):
            avatar_url = ''  # Dead URL, ignore it
            profile.avatar_url = ''
            profile.save(update_fields=['avatar_url'])
        context['existing_avatar_url'] = avatar_url
        context['existing_avatar_gender'] = profile.avatar_gender or ''
        context['is_initialized'] = profile.is_initialized
        return context

class CharacterImportView(LoginRequiredMixin, TemplateView):
    """Home → Import Avatar: local GLB/FBX or Xaman NFT into game view. Auto-rig is a later hook."""
    template_name = 'character_import.html'
    login_url = 'training:login'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        from django.conf import settings
        context['xaman_api_key'] = getattr(settings, 'XAMAN_API_KEY', '') or ''
        context['xaman_can_qr'] = bool(getattr(settings, 'XAMAN_API_SECRET', ''))
        return context


class CharacterSelectView(LoginRequiredMixin, TemplateView):
    template_name = 'character_select.html'
    login_url = 'training:login'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        profile = self.request.user.profile
        # Filter out dead Ready Player Me URLs
        if profile.avatar_url and ('readyplayer' in profile.avatar_url or 'rpm' in profile.avatar_url):
            profile.avatar_url = ''
            profile.save(update_fields=['avatar_url'])
        context['profile'] = profile
        return context

class LeaderboardView(LoginRequiredMixin, TemplateView):
    template_name = 'leaderboard.html'
    login_url = 'training:login'
    
    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        profile = self.request.user.profile
        
        # Get top 30 players ordered by exp descending, tiebreak on id
        top_players = list(RobotProfile.objects.all().order_by('-exp', 'id')[:30])
        user_in_top = any(p.id == profile.id for p in top_players)
        
        context['profile'] = profile
        context['top_players'] = top_players
        context['user_in_top'] = user_in_top
        return context

class ArenaView(LoginRequiredMixin, TemplateView):
    template_name = 'arena.html'
    login_url = 'training:login'
    
    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context['sectors'] = ArenaSector.objects.all()
        if not context['sectors'].exists():
            ArenaSector.objects.create(name='SECTOR 7G', description='HIGH ACTIVITY', pos_x=45, pos_y=30, activity_level='HIGH')
            ArenaSector.objects.create(name='WASTE-ZONE', description='LEVEL 50+', pos_x=70, pos_y=60, activity_level='MEDIUM')
            context['sectors'] = ArenaSector.objects.all()
        context['profile'] = self.request.user.profile
        return context

class ChargeView(LoginRequiredMixin, TemplateView):
    template_name = 'charge.html'
    login_url = 'training:login'
    
    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context['profile'] = self.request.user.profile
        return context

class LogoutView(View):
    def get(self, request):
        logout(request)
        return redirect('training:splash')

    def post(self, request):
        logout(request)
        return redirect('training:splash')

class TutorialView(LoginRequiredMixin, TemplateView):
    template_name = 'tutorial.html'
    login_url = 'training:login'

class TrainingLoadingView(LoginRequiredMixin, TemplateView):
    template_name = 'training_loading.html'
    login_url = 'training:login'

class ArenaPlayView(LoginRequiredMixin, TemplateView):
    template_name = 'arena_play.html'
    login_url = 'training:login'

class ArenaMapView(LoginRequiredMixin, TemplateView):
    template_name = 'arena_map.html'
    login_url = 'training:login'

class ArenaReferenceView(LoginRequiredMixin, TemplateView):
    template_name = 'arena_reference.html'
    login_url = 'training:login'

class StoryView(LoginRequiredMixin, TemplateView):
    template_name = 'story.html'
    login_url = 'training:login'

class FreeRoamingView(LoginRequiredMixin, TemplateView):
    """Story → Free Roaming: ship interior movement test with XSQUAD character."""
    template_name = 'free_roaming.html'
    login_url = 'training:login'

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        from django.conf import settings
        profile = self.request.user.profile
        # Prefer animated locomotion rig for smooth walk/run (Dan RPG pack).
        # NFT/skinned avatars can still be injected via AVAFreeRoam.setCharacterUrl.
        locomotion = getattr(settings, 'FREE_ROAM_LOCOMOTION_MODEL', '') or ''
        avatar = (profile.avatar_url or '').strip()
        if not avatar or 'readyplayer' in avatar or 'rpm' in avatar:
            avatar = getattr(settings, 'FREE_CHARACTER_MALE', '/static/models/xsquad_male.glb')
        context['profile'] = profile
        context['roam_character_url'] = locomotion or avatar
        context['roam_visual_avatar_url'] = avatar
        context['roam_environment_url'] = getattr(settings, 'FREE_ROAM_ENVIRONMENT', '') or ''
        context['roam_procedural'] = getattr(settings, 'FREE_ROAM_USE_PROCEDURAL_SHIP', True)
        imported = {}
        if isinstance(profile.appearance_data, dict):
            imported = profile.appearance_data.get('imported_avatar') or {}
        context['roam_import_url'] = (imported.get('url') or '').strip()
        context['roam_import_source'] = (imported.get('source') or '').strip()
        return context

# API VIEWS

@method_decorator(csrf_exempt, name='dispatch')
class AvaturnSessionAPI(LoginRequiredMixin, View):
    """Creates an Avaturn session via their REST API.
    Falls back to demo.avaturn.dev if no API key is configured."""
    def get(self, request):
        if request.user.profile.is_initialized or request.user.profile.avatar_url:
            return JsonResponse({'status': 'error', 'message': 'Avatar already created. Please complete setup.'}, status=403)
        
        from django.conf import settings
        api_key = getattr(settings, 'AVATURN_API_KEY', '')
        subdomain = getattr(settings, 'AVATURN_SUBDOMAIN', 'demo')

        if api_key:
            # Production mode: create session via Avaturn REST API
            try:
                # 1. Create or get anonymous user ID
                if not request.user.profile.avaturn_user_id:
                    user_req = urllib.request.Request(
                        'https://api.avaturn.me/api/v1/users/new',
                        data=json.dumps({}).encode('utf-8'),
                        headers={'Authorization': f'Bearer {api_key}', 'Content-Type': 'application/json'},
                        method='POST'
                    )
                    with urllib.request.urlopen(user_req, timeout=15) as u_resp:
                        u_data = json.loads(u_resp.read().decode('utf-8'))
                        request.user.profile.avaturn_user_id = u_data.get('id', '')
                        request.user.profile.save()

                # 2. Create session linked to the anonymous user
                session_payload = {}
                if request.user.profile.avaturn_user_id:
                    session_payload['user_id'] = request.user.profile.avaturn_user_id

                api_url = 'https://api.avaturn.me/api/v1/sessions/new'
                req_data = json.dumps(session_payload).encode('utf-8')
                req = urllib.request.Request(
                    api_url,
                    data=req_data,
                    headers={
                        'Authorization': f'Bearer {api_key}',
                        'Content-Type': 'application/json',
                    },
                    method='POST'
                )
                with urllib.request.urlopen(req, timeout=15) as resp:
                    result = json.loads(resp.read().decode('utf-8'))
                    session_url = result.get('url', '')
                    if session_url:
                        return JsonResponse({'status': 'success', 'url': session_url, 'mode': 'api'})
            except Exception as e:
                pass  # Fall through to demo mode

        # Demo mode fallback
        demo_url = f'https://{subdomain}.avaturn.dev' if subdomain != 'demo' else 'https://demo.avaturn.dev'
        return JsonResponse({'status': 'success', 'url': demo_url, 'mode': 'demo'})

@method_decorator(csrf_exempt, name='dispatch')
class SaveCharacterAPI(LoginRequiredMixin, View):
    def post(self, request):
        try:
            data = json.loads(request.body)
            profile = request.user.profile

            # Enforce trait locking: reject changes if already initialized
            if profile.is_initialized:
                return JsonResponse({
                    'status': 'error',
                    'message': 'Character is already initialized. Traits are permanently locked.'
                }, status=403)

            profile.unit_name = data.get('name', profile.unit_name)
            
            appearance = data.get('appearance', {})
            profile.appearance_data = appearance

            # Map the 100 point trait system to specific columns
            # Traits are ONLY set during initial generation and then locked
            traits = appearance.get('traits', {})
            if traits:
                try:
                    parsed_traits = {k: int(v) for k, v in traits.items()}
                    total_points = sum(parsed_traits.values())
                    required_traits = ['health','attack','long_attack','defense','energy','stamina','resistance','speed','accuracy','intellect','stealth']
                    all_min_one = all(parsed_traits.get(t, 0) >= 1 for t in required_traits)
                    
                    if total_points <= 100 and all_min_one:
                        profile.health = parsed_traits.get('health', profile.health)
                        profile.attack = parsed_traits.get('attack', profile.attack)
                        profile.long_attack = parsed_traits.get('long_attack', profile.long_attack)
                        profile.defense = parsed_traits.get('defense', profile.defense)
                        profile.energy = parsed_traits.get('energy', profile.energy)
                        profile.stamina = parsed_traits.get('stamina', profile.stamina)
                        profile.resistance = parsed_traits.get('resistance', profile.resistance)
                        profile.speed = parsed_traits.get('speed', profile.speed)
                        profile.accuracy = parsed_traits.get('accuracy', profile.accuracy)
                        profile.intellect = parsed_traits.get('intellect', profile.intellect)
                        profile.stealth = parsed_traits.get('stealth', profile.stealth)
                        profile.is_initialized = True
                    else:
                        return JsonResponse({
                            'status': 'error',
                            'message': 'Invalid traits: Total must be <= 100 and each trait must be >= 1.'
                        }, status=400)
                except (ValueError, TypeError):
                    pass # Fallback to existing if corrupt data is sent

            # Initialize exp for new char
            profile.exp += 10 
            profile.save()
            return JsonResponse({'status': 'success', 'message': 'Character saved successfully'})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@method_decorator(csrf_exempt, name='dispatch')
class SaveAvatarAPI(LoginRequiredMixin, View):
    """Saves the Avaturn-generated avatar data to the user's profile."""
    def post(self, request):
        try:
            data = json.loads(request.body)
            avatar_url = data.get('avatar_url', '').strip()
            if not avatar_url:
                return JsonResponse({'status': 'error', 'message': 'No avatar_url provided'}, status=400)
            profile = request.user.profile
            profile.avatar_url = avatar_url
            # Store Avaturn metadata
            avatar_id = data.get('avatar_id', '').strip()
            if avatar_id:
                profile.avatar_id = avatar_id
            avatar_gender = data.get('gender', '').strip()
            if avatar_gender:
                profile.avatar_gender = avatar_gender
            # Also update unit_name if provided
            name = data.get('name', '').strip()
            if name:
                profile.unit_name = name
            profile.save()
            return JsonResponse({'status': 'success', 'avatar_url': avatar_url})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@method_decorator(csrf_exempt, name='dispatch')
class GetAvatarAPI(LoginRequiredMixin, View):
    """Returns the current user's avatar URL and profile state."""
    def get(self, request):
        try:
            profile = request.user.profile
            return JsonResponse({
                'status': 'success',
                'avatar_url': profile.avatar_url or '',
                'unit_name': profile.unit_name,
                'is_initialized': profile.is_initialized,
            })
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@method_decorator(csrf_exempt, name='dispatch')
class UpdateStatsAPI(LoginRequiredMixin, View):
    def post(self, request):
        try:
            data = json.loads(request.body)
            profile = request.user.profile
            profile.stamina = data.get('stamina', profile.stamina)
            profile.health = data.get('health', profile.health)
            profile.exp += data.get('exp_gain', 0)
            
            # AI Logic: Level up
            if profile.exp >= profile.level * 100:
                profile.level += 1
                profile.exp = 0
                
            profile.save()
            return JsonResponse({'status': 'success', 'level': profile.level, 'exp': profile.exp})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)

@method_decorator(csrf_exempt, name='dispatch')
class PurchaseAPI(LoginRequiredMixin, View):
    def post(self, request):
        try:
            data = json.loads(request.body)
            profile = request.user.profile
            cost = data.get('cost', 0)
            if profile.tokens >= cost:
                profile.tokens -= cost
                profile.save()
                return JsonResponse({'status': 'success', 'new_balance': profile.tokens})
            else:
                return JsonResponse({'status': 'error', 'message': 'Insufficient tokens'}, status=400)
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)


IMPORT_EXT = {'.glb', '.fbx'}
IMPORT_MAX_BYTES = 150 * 1024 * 1024


def _save_imported_avatar(profile, url, source, wallet='', filename=''):
    data = profile.appearance_data if isinstance(profile.appearance_data, dict) else {}
    data['imported_avatar'] = {
        'url': url,
        'source': source,
        'wallet': wallet or '',
        'filename': filename or '',
    }
    profile.appearance_data = data
    profile.save(update_fields=['appearance_data'])


def _nft_url_ok(url):
    u = (url or '').strip()
    if not u:
        return False
    low = u.lower()
    if not (low.startswith('http://') or low.startswith('https://') or low.startswith('ipfs://') or '/ipfs/' in low):
        return False
    if re.search(r'\.(glb|fbx)($|\?)', low):
        return True
    return 'ipfs' in low


@method_decorator(csrf_exempt, name='dispatch')
class ImportAvatarAPI(LoginRequiredMixin, View):
    """Home → Import Avatar: store GLB/FBX file or NFT URL, then Free Roam loads it as game view."""
    login_url = 'training:login'

    def post(self, request):
        from django.conf import settings
        profile = request.user.profile
        wallet = (request.POST.get('wallet') or '').strip()[:200]
        source = (request.POST.get('source') or '').strip().lower()
        nft_url = (request.POST.get('nft_url') or '').strip()
        upload = request.FILES.get('file')

        try:
            if upload:
                ext = Path(upload.name or '').suffix.lower()
                if ext not in IMPORT_EXT:
                    return JsonResponse({'status': 'error', 'message': 'GLB or FBX only'}, status=400)
                if upload.size and upload.size > IMPORT_MAX_BYTES:
                    return JsonResponse({'status': 'error', 'message': 'File too large (max 150MB)'}, status=400)
                dest_dir = Path(settings.MEDIA_ROOT) / 'imports' / str(request.user.id)
                dest_dir.mkdir(parents=True, exist_ok=True)
                safe = re.sub(r'[^A-Za-z0-9._-]', '_', Path(upload.name).name)[:80] or ('avatar' + ext)
                if not safe.lower().endswith(ext):
                    safe = safe + ext
                dest = dest_dir / safe
                with dest.open('wb') as out:
                    for chunk in upload.chunks():
                        out.write(chunk)
                url = f"{settings.MEDIA_URL}imports/{request.user.id}/{safe}"
                _save_imported_avatar(profile, url, 'file', wallet, safe)
            elif nft_url:
                if not _xrpl_address_ok(wallet):
                    return JsonResponse({'status': 'error', 'message': 'Connect Xaman (XRPL) wallet first'}, status=400)
                if not _nft_url_ok(nft_url):
                    return JsonResponse({'status': 'error', 'message': 'NFT must be a GLB or FBX URL'}, status=400)
                _save_imported_avatar(profile, nft_url, 'nft', wallet, Path(nft_url.split('?')[0]).name)
                url = nft_url
            else:
                return JsonResponse({'status': 'error', 'message': 'Add a GLB/FBX file or an NFT URL'}, status=400)

            game = reverse('training:free_roaming') + '?import=1'
            return JsonResponse({'status': 'success', 'url': url, 'game_url': game})
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)


XRPL_ADDR_RE = re.compile(r'^r[1-9A-HJ-NP-Za-km-z]{24,34}$')


def _xrpl_address_ok(addr):
    return bool(XRPL_ADDR_RE.match((addr or '').strip()))


def _hex_uri_to_text(value):
    raw = (value or '').strip()
    if not raw:
        return ''
    if raw.startswith('http') or raw.startswith('ipfs'):
        return raw
    try:
        blob = bytes.fromhex(raw[2:] if raw.lower().startswith('0x') else raw)
        return blob.decode('utf-8', 'replace').strip('\x00')
    except Exception:
        return raw


def _ipfs_to_http(uri):
    u = (uri or '').strip()
    if u.startswith('ipfs://'):
        path = u[7:]
        if path.startswith('ipfs/'):
            path = path[5:]
        return 'https://ipfs.io/ipfs/' + path
    return u


def _looks_3d(url):
    low = (url or '').lower()
    return bool(re.search(r'\.(glb|gltf|fbx)($|\?)', low))


def _xrpl_rpc(method, params):
    from django.conf import settings
    rpc = getattr(settings, 'XRPL_JSON_RPC', 'https://xrplcluster.com')
    payload = json.dumps({'method': method, 'params': [params]}).encode()
    req = urllib.request.Request(
        rpc,
        data=payload,
        headers={'Content-Type': 'application/json', 'User-Agent': 'AVA-Import/1.0'},
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=12) as resp:
        return json.loads(resp.read().decode('utf-8', 'replace'))


def _fetch_json(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'AVA-Import/1.0', 'Accept': 'application/json'})
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode('utf-8', 'replace'))


def _model_url_from_metadata(meta):
    if not isinstance(meta, dict):
        return ''
    for key in ('animation_url', 'animationUrl', 'model', 'model_url', 'glb', 'fbx'):
        val = meta.get(key) or ''
        if isinstance(val, str) and _looks_3d(val):
            return _ipfs_to_http(val)
    files = meta.get('files') or meta.get('assets') or []
    if isinstance(files, list):
        for item in files:
            if isinstance(item, str) and _looks_3d(item):
                return _ipfs_to_http(item)
            if isinstance(item, dict):
                u = item.get('uri') or item.get('url') or item.get('src') or ''
                if _looks_3d(u):
                    return _ipfs_to_http(u)
    return ''


def _xaman_headers():
    from django.conf import settings
    key = getattr(settings, 'XAMAN_API_KEY', '') or ''
    secret = getattr(settings, 'XAMAN_API_SECRET', '') or ''
    return {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'X-API-Key': key,
        'X-API-Secret': secret,
    }


@method_decorator(csrf_exempt, name='dispatch')
class XamanSignInAPI(LoginRequiredMixin, View):
    """Create a Xaman SignIn payload (QR / deeplink). Needs API key + secret."""
    login_url = 'training:login'

    def post(self, request):
        from django.conf import settings
        key = getattr(settings, 'XAMAN_API_KEY', '') or ''
        secret = getattr(settings, 'XAMAN_API_SECRET', '') or ''
        if not key or not secret:
            return JsonResponse({
                'status': 'error',
                'code': 'no_xaman_secret',
                'message': 'Xaman SignIn QR needs XAMAN_API_KEY and XAMAN_API_SECRET',
                'has_api_key': bool(key),
            }, status=501)
        body = json.dumps({
            'txjson': {'TransactionType': 'SignIn'},
            'options': {'expire': 5},
        }).encode()
        req = urllib.request.Request(
            'https://xumm.app/api/v1/platform/payload',
            data=body,
            headers=_xaman_headers(),
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode('utf-8', 'replace'))
        except urllib.error.HTTPError as e:
            return JsonResponse({'status': 'error', 'message': e.read().decode('utf-8', 'replace')[:300]}, status=400)
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)
        refs = data.get('refs') or {}
        nxt = data.get('next') or {}
        return JsonResponse({
            'status': 'success',
            'uuid': data.get('uuid') or '',
            'qr_png': refs.get('qr_png') or '',
            'deeplink': nxt.get('always') or '',
        })


@method_decorator(csrf_exempt, name='dispatch')
class XamanPayloadAPI(LoginRequiredMixin, View):
    """Poll Xaman payload until the user signs in the Xaman app."""
    login_url = 'training:login'

    def get(self, request, uuid):
        from django.conf import settings
        if not getattr(settings, 'XAMAN_API_SECRET', ''):
            return JsonResponse({'status': 'error', 'message': 'Xaman secret not configured'}, status=501)
        uid = re.sub(r'[^a-zA-Z0-9-]', '', uuid or '')
        if not uid:
            return JsonResponse({'status': 'error', 'message': 'Invalid payload'}, status=400)
        req = urllib.request.Request(
            f'https://xumm.app/api/v1/platform/payload/{uid}',
            headers=_xaman_headers(),
            method='GET',
        )
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode('utf-8', 'replace'))
        except Exception as e:
            return JsonResponse({'status': 'error', 'message': str(e)}, status=400)
        meta = data.get('meta') or {}
        response = data.get('response') or {}
        account = (response.get('account') or '').strip()
        return JsonResponse({
            'status': 'success',
            'signed': bool(meta.get('signed')),
            'cancelled': bool(meta.get('cancelled') or meta.get('expired')),
            'account': account,
        })


@method_decorator(csrf_exempt, name='dispatch')
class XrplNftsAPI(LoginRequiredMixin, View):
    """List XRPL NFTs for a Xaman r-address, plus optional Dan test NFTs."""
    login_url = 'training:login'

    def get(self, request):
        from django.conf import settings
        account = (request.GET.get('account') or '').strip()
        if not _xrpl_address_ok(account):
            return JsonResponse({'status': 'error', 'message': 'Valid XRPL r-address required'}, status=400)
        nfts = []
        rpc_error = ''
        rows = []
        try:
            result = _xrpl_rpc('account_nfts', {'account': account, 'ledger_index': 'validated'})
            rows = ((result.get('result') or {}).get('account_nfts') or [])
            if (result.get('result') or {}).get('error'):
                rpc_error = (result.get('result') or {}).get('error_message') or (result.get('result') or {}).get('error') or ''
                rows = []
        except Exception as e:
            rpc_error = str(e)
        for row in rows:
            uri_text = _hex_uri_to_text(row.get('URI') or row.get('uri') or '')
            http_uri = _ipfs_to_http(uri_text)
            model_url = http_uri if _looks_3d(http_uri) else ''
            if not model_url and http_uri.startswith('http'):
                try:
                    meta = _fetch_json(http_uri)
                    model_url = _model_url_from_metadata(meta)
                    name = (meta.get('name') if isinstance(meta, dict) else '') or ''
                except Exception:
                    name = ''
            else:
                name = ''
            nfts.append({
                'id': row.get('NFTokenID') or row.get('nft_id') or '',
                'issuer': row.get('Issuer') or '',
                'uri': uri_text,
                'model_url': model_url,
                'name': name or (row.get('NFTokenID') or '')[:10],
                'test': False,
            })
        tests = []
        for item in getattr(settings, 'XAMAN_TEST_NFTS', []) or []:
            if not isinstance(item, dict):
                continue
            tests.append({
                'id': item.get('id') or item.get('NFTokenID') or '',
                'issuer': item.get('issuer') or '',
                'uri': item.get('uri') or '',
                'model_url': item.get('model_url') or item.get('url') or '',
                'name': item.get('name') or 'TEST NFT',
                'test': True,
            })
        return JsonResponse({
            'status': 'success',
            'account': account,
            'nfts': tests + nfts,
            'count': len(tests) + len(nfts),
            'rpc_error': rpc_error,
        })
