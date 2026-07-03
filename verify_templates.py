import os

def check():
    with open('templates/base.html', 'r', encoding='utf-8') as f:
        base_html = f.read()
    with open('templates/home.html', 'r', encoding='utf-8') as f:
        home_html = f.read()

    # Check footer box
    footer_part = base_html.split('<!-- Footer -->')[1]
    print("Footer Box Present:", "brand-logo-box" in footer_part)

    # Check text
    print("Header AVATAR TRAINING Present:", "AVATAR TRAINING" in base_html)
    print("Home AVATAR CREATE Present:", "AVATAR CREATE" in home_html)

if __name__ == '__main__':
    check()
