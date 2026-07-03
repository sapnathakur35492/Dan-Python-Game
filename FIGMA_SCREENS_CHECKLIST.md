# Figma → Website screens checklist (no screen missed)

| # | Figma screen | Website page | URL | Status |
|---|--------------|-------------|-----|--------|
| 1 | Splash (AVA + TRAINING APP) | Splash | `/` | ✅ |
| 2 | Main Menu (Wallet Connect, Character Training, Create, Leaderboard, Settings, OPMF) | Home | `/home/` | ✅ |
| 3 | Login (Email, Password, Forget password, Register link) | Login | `/login/` | ✅ |
| 4 | Registration (Email, Password, Confirm, Checkbox, Register) | Register | `/register/` | ✅ |
| 5 | Settings (Audio: Master/Music/Voice/Ambient; Controls: Camera, Y-axis, Subtitles, Brightness, Save) | Settings | `/settings/` | ✅ |
| 6 | Loading / Training (“Loading…”, “Welcome to character Training part…”, “lets start…”) | Training Loading | `/arena/loading/` | ✅ |
| 7 | Character stats (headshot + Level/Exp, stats list, Upgrade, Training Arena) | Character Training | `/character/` | ✅ |
| 8 | Character full body card (same buttons) | Character Training | `/character/` (right card) | ✅ |
| 9 | Character select (frame, arrows, HELLO/Level/Exp, TRAIT/Level tabs, trait list, Start) | Character Select | `/character/select/` | ✅ |
| 10 | Character create / No character | Character Create | `/character/create/` | ✅ |
| 11 | Character status (avatar, status inputs with icons, Update Character, Training Arena) | Character Training | `/character/` | ✅ |
| 12 | Charge (currency list XRP/XDX/XSQUAD/XIO/XSPECTAR/OVO, How many traits, Sign, Done) | Charge | `/charge/` | ✅ |
| 13 | Arena Room (training list: Health, Attack, Long Attack, … 10 types) | Arena | `/arena/` | ✅ |
| 14 | In-Arena HUD (Stamina/Resistance/Health bars, “In ARENA ROOM”, HIDE/BLOCK, D-pad, LONG ATTACK/AIM/ATK/RUN) | Arena Play | `/arena/play/` | ✅ |
| 15 | Our Arena Map – map guide (HANTAR, start point, open door, etc.) | Arena Map | `/arena/map/` | ✅ |
| 16 | Our Arena Map – player/enemies 25×25 view | Arena Map | `/arena/map/` | ✅ |
| 17 | Arena Room Build Reference (for UE5 dev) | Arena Reference | `/arena/reference/` | ✅ |
| 18 | Tutorial (Teach to play, image, Start Tutorial, Link to health training, Back to main menu) | Tutorial | `/tutorial/` | ✅ |
| 19 | Leaderboard | Leaderboard | `/leaderboard/` | ✅ |

**Total: 19 Figma screens → 18 website routes (some screens share one page).**

## Quick test (run server then open in browser)

```bash
python manage.py runserver
```

- Splash: http://127.0.0.1:8000/
- Home: http://127.0.0.1:8000/home/
- Login: http://127.0.0.1:8000/login/
- Register: http://127.0.0.1:8000/register/
- Settings: http://127.0.0.1:8000/settings/
- Character: http://127.0.0.1:8000/character/
- Character Create: http://127.0.0.1:8000/character/create/
- Character Select: http://127.0.0.1:8000/character/select/
- Leaderboard: http://127.0.0.1:8000/leaderboard/
- Arena: http://127.0.0.1:8000/arena/
- Arena Play: http://127.0.0.1:8000/arena/play/
- Training Loading: http://127.0.0.1:8000/arena/loading/
- Arena Map: http://127.0.0.1:8000/arena/map/
- Arena Reference: http://127.0.0.1:8000/arena/reference/
- Charge: http://127.0.0.1:8000/charge/
- Tutorial: http://127.0.0.1:8000/tutorial/
