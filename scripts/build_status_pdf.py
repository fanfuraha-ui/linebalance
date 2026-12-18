"""Builds LineBalance-Lite-Status.pdf: where the project stands, what remains,
software used, costs, and where every file lives.
Usage: python3 scripts/build_status_pdf.py [out.pdf]   (needs reportlab)
"""
import os
import sys

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.pdfmetrics import registerFontFamily
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import Image, Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle, CondPageBreak

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'LineBalance-Lite-Status.pdf')
DATE = 'Friday 18 December 2026'

FD = '/usr/share/fonts/truetype/dejavu/'
pdfmetrics.registerFont(TTFont('Sans', FD + 'DejaVuSans.ttf'))
pdfmetrics.registerFont(TTFont('Sans-B', FD + 'DejaVuSans-Bold.ttf'))
registerFontFamily('Sans', normal='Sans', bold='Sans-B', italic='Sans', boldItalic='Sans-B')

INK = colors.HexColor('#1b1d1f')
THREAD = colors.HexColor('#f2b705')
TINT = colors.HexColor('#fff4cc')
GREY = colors.HexColor('#5d6166')
LIGHT = colors.HexColor('#f0eee6')
LINE = colors.HexColor('#d9d6cc')

S = {
    'title': ParagraphStyle('title', fontName='Sans-B', fontSize=26, leading=31, textColor=INK, spaceAfter=4),
    'sub': ParagraphStyle('sub', fontName='Sans', fontSize=11.5, leading=16, textColor=GREY, spaceAfter=12),
    'h1': ParagraphStyle('h1', fontName='Sans-B', fontSize=15, leading=20, textColor=INK, spaceBefore=12, spaceAfter=6),
    'p': ParagraphStyle('p', fontName='Sans', fontSize=9.4, leading=13.5, textColor=INK, spaceAfter=5),
    'cap': ParagraphStyle('cap', fontName='Sans', fontSize=8.2, leading=11, textColor=GREY, spaceBefore=3, spaceAfter=8),
    'cell': ParagraphStyle('cell', fontName='Sans', fontSize=8.3, leading=11, textColor=INK),
    'cellb': ParagraphStyle('cellb', fontName='Sans-B', fontSize=8.3, leading=11, textColor=INK),
    'note': ParagraphStyle('note', fontName='Sans', fontSize=9.2, leading=13, backColor=TINT, borderPadding=(6, 8, 6, 8),
                           spaceBefore=6, spaceAfter=10, leftIndent=8, rightIndent=8, textColor=INK),
    'bullet': ParagraphStyle('bullet', fontName='Sans', fontSize=9.2, leading=13, textColor=INK, leftIndent=12, bulletIndent=2, spaceAfter=3),
}


def P(t, s='p'):
    return Paragraph(t, S[s])


def table(rows, widths, header=True, first_bold=False):
    data = []
    for r, row in enumerate(rows):
        data.append([Paragraph(c, S['cellb' if (header and r == 0) or (first_bold and i == 0) else 'cell']) for i, c in enumerate(row)])
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    st = [('VALIGN', (0, 0), (-1, -1), 'TOP'), ('LINEBELOW', (0, 0), (-1, -1), 0.4, LINE),
          ('TOPPADDING', (0, 0), (-1, -1), 3.5), ('BOTTOMPADDING', (0, 0), (-1, -1), 3.5),
          ('LEFTPADDING', (0, 0), (-1, -1), 5), ('RIGHTPADDING', (0, 0), (-1, -1), 5)]
    if header:
        st.append(('LINEBELOW', (0, 0), (-1, 0), 1.4, INK))
    st += [('BACKGROUND', (0, r), (-1, r), LIGHT) for r in range(1 if header else 0, len(rows)) if r % 2 == 0]
    t.setStyle(TableStyle(st))
    return t


def bullets(items):
    return [Paragraph(i, S['bullet'], bulletText='•') for i in items]


LIVE = 'https://fanfuraha-ui.github.io/linebalance/'
REPO = 'https://github.com/fanfuraha-ui/linebalance'
story = [P('LineBalance Lite', 'title'),
         P(f'Project status as of {DATE} · what is done, what remains, the software used, and where every file lives', 'sub')]
story.append(table([
    ['Where we are', 'In one line'],
    ['Stage', 'Working MVP is live and installable on Android tablets. It runs fully on the tablet with a built-in demo shift. '
              'The shared backend (Supabase) is written and tested, but not switched on.'],
    ['Live app', f'<link href="{LIVE}">{LIVE}</link>'],
    ['Code', f'<link href="{REPO}">{REPO}</link> (public; tests and deploy pass on every push)'],
    ['Next step', 'Check the operation list and SAMs with one factory\'s work-study person, then run the one-week paper study on one line (plan in the MVP report, section 6).'],
], [30 * mm, 144 * mm], first_bold=True))

story.append(P('1. What is built and working', 'h1'))
story.append(table([
    ['Piece', 'State', 'Notes'],
    ['Tablet app (PWA), English and Swahili', 'Live', 'Installs from Chrome, opens offline. Left rail with 7 screens; touch targets 56–96 px; board readable from 2 m.'],
    ['Bundle-ticket scanning', 'Live', 'Operator badge, then coupon QR codes. Camera (Chrome\'s built-in reader, jsQR fallback) or a USB/Bluetooth hand scanner. Duplicate coupons refused. Green/red full-screen flash, beep and vibration.'],
    ['Live line board', 'Live', '20 station tiles, pieces vs target per hour, colour + icon + word: on target, watch, slow, bottleneck, idle / waiting for work. Hour picker and big-screen mode.'],
    ['Hourly rebalance suggestions', 'Live, tested', 'Four written rules (helper assist, skilled move, split time, check station). Each shows expected gain in pcs/hr and efficiency before/after. Apply or skip is logged.'],
    ['End-of-day report', 'Live', 'Output vs target, line efficiency, time lost (idle vs slow) per operation, top 3 bottlenecks, output per hour. Share as WhatsApp image (1080×1350 PNG) or save as PDF.'],
    ['Ticket generator', 'Live', 'Style, cut, colour, pieces per size, bundle size → A4 sheets of 15 tear-off QR coupons per bundle. Operator badges print too.'],
    ['Paper-study mode', 'Live', 'Station, operation, pieces, hour: four taps per sheet line, no keyboard.'],
    ['Efficiency maths and engine', 'Tested', '14 automated tests (formulas, WIP, idle time, a machine-stoppage case, day totals, QR print-and-read round trip).'],
    ['Seed data', 'Done, typical', 'Line 3, PL-100 pique polo, 15 operations, 20 operators, garment SAM 10.79. SAMs are typical values, not measured in a factory.'],
    ['Database (Supabase)', 'Written, tested', 'Schema, security rules, join-by-code and report views tested on Postgres 16. One-paste file: supabase/setup.sql. Not installed on a real project yet.'],
    ['Auto-test and auto-deploy', 'Live', 'Every push to main runs the tests and updates the live site.'],
    ['MVP report PDF', 'Done', 'Architecture, database, screens, maths, code walk-through, one-week paper study, manager dashboard (13 pages).'],
], [42 * mm, 24 * mm, 108 * mm]))
story.append(Spacer(1, 8))
story.append(Image(os.path.join(ROOT, 'docs', 'screens-montage.jpg'), width=174 * mm, height=174 * mm * 820 / 1960))
story.append(P('Screens from the live build (demo shift): line board, rebalance, scan, day report, paper entry, ticket generator.', 'cap'))

story.append(P('2. What works without Supabase, and what needs it', 'h1'))
story.append(table([
    ['Works today with no backend', 'Needs Supabase (not on yet)'],
    ['Scanning, paper entry, ticket and badge printing', 'More than one tablet on the same line seeing the same scans'],
    ['Line board, rebalance suggestions, day report, WhatsApp image, PDF', 'The manager watching the board from the office PC'],
    ['Offline use after the first visit; install to home screen', 'Backup: scans are lost if the tablet\'s browser data is cleared'],
    ['Demo shift for training and sales demos', 'The 30-day statistics (daily output, paper vs scan rows, moves applied)'],
    ['Changing who sits where from the Setup screen', 'Managers editing operations, SAMs and skills without a code change'],
], [87 * mm, 87 * mm]))
story.append(P('<b>Analogy.</b> Today each tablet keeps its own production register. Supabase is the head-office ledger that every '
               'tablet copies into whenever it has a signal, so the manager sees the whole line and nothing is lost if a tablet breaks.', 'note'))

story.append(CondPageBreak(60 * mm))
story.append(P('3. What remains, in order', 'h1'))
story.append(table([
    ['#', 'Task', 'Who', 'Effort', 'Blocked by'],
    ['1', 'Choose a pilot factory and line. Check the 15 operations and SAMs against their own breakdown; I update seed.js and seed.sql.', 'You, factory IE; me', '1 visit + 1 h', 'A willing factory'],
    ['2', 'Create the Supabase project, paste supabase/setup.sql, turn on anonymous sign-ins, send me the Project URL and anon key. I connect the app.', 'You, then me', '10 min', 'Your Supabase login'],
    ['3', 'A supervisor reviews all Swahili text; I apply the corrections.', 'Supervisor, me', '2 h', 'None'],
    ['4', 'Test on the real tablet and printer: print coupons on 80 g paper, scan under the factory\'s lighting, try a Bluetooth hand scanner, install to home screen.', 'You', '½ day', 'Step 1'],
    ['5', 'Run the one-week paper study (Mon prep, Tue–Wed baseline, Thu–Fri suggestions, Sat review).', 'You, supervisor', '1 week', 'Steps 1, 3, 4'],
    ['6', 'Continue to the 30-day validation with scanners; weekly review of output, uptake of suggestions and data accuracy.', 'You, me', '30 days', 'Step 5 result'],
    ['7', 'Later, if the pilot says go: manager admin screen (operations, SAMs, skills), several lines and styles, style changeover, skill ratings learned from scan history.', 'Me', 'Weeks', 'Pilot result'],
], [7 * mm, 92 * mm, 27 * mm, 20 * mm, 28 * mm]))

story.append(P('4. Known gaps and risks', 'h1'))
story += bullets([
    '<b>Numbers are simulated.</b> Every figure in the demo and the MVP report comes from a simulated shift with typical SAMs. Real factory data starts with task 5.',
    '<b>Swahili is a draft.</b> Written by me, not by a floor supervisor. Treat it as a draft until task 3 is done.',
    '<b>One line, one style per tablet.</b> The database supports several, the screens do not yet.',
    '<b>Hourly numbers move in whole bundles.</b> With bundles of 30 an hour can look jumpy; bundles of 10–12 give steadier figures. The engine uses scan spacing to smooth this.',
    '<b>Skill ratings are typed in by hand.</b> A wrong rating gives a wrong prediction for a move; supervisors keep the final say on every move.',
    '<b>Camera scanning is untested on a real factory floor.</b> Works in Chrome; dust, glare and crumpled coupons may need a hand scanner (about KES 3,000–6,000).',
    '<b>People data.</b> Names and output per person are sensitive. Tell operators what is recorded and why, and do not use the study data for pay or discipline.',
    '<b>Public site, no secrets.</b> The Supabase anon key is meant to be public and row-level rules protect each factory. Never put the service_role key in the repo.',
    '<b>GitHub limits.</b> My GitHub connection cannot create repositories or switch on Pages, so you did those two steps. Pushing works.',
])

story.append(CondPageBreak(80 * mm))
story.append(P('5. Software and tools used', 'h1'))
story.append(table([
    ['Software', 'Used for', 'Licence / cost'],
    ['HTML, CSS, JavaScript (ES modules)', 'The whole app. No framework and no build step, so it loads fast on cheap tablets.', 'Open standards, free'],
    ['Browser features: IndexedDB, Service Worker, Web App Manifest, BarcodeDetector, camera, Web Audio, Vibration, Web Share, Canvas, Print', 'Offline storage, installing, scanning, beep and vibrate, WhatsApp sharing, PNG and PDF reports', 'Built into Chrome on Android, free'],
    ['qrcode-generator 1.5.2 (Kazuhiko Arase)', 'Drawing the QR codes on bundle coupons and operator badges', 'MIT, free'],
    ['jsQR 1.4.0', 'Reading QR codes from the camera where Chrome\'s built-in reader is missing', 'Apache-2.0, free'],
    ['Supabase (Postgres, REST API, Auth)', 'Shared database, anonymous tablet sign-in, row-level security, report views', 'Free tier; paid plans if outgrown'],
    ['PostgreSQL 16', 'Testing the schema, seed data and security rules before Supabase', 'Open source, free'],
    ['Node.js 22 (built-in test runner)', 'Unit tests and the seed-SQL generator', 'Open source, free'],
    ['Playwright 1.66 + Google Chrome 158', 'End-to-end test of every screen at tablet size, offline check, screenshots', 'Apache-2.0 / free'],
    ['Python 3.13, ReportLab 5.0, Pillow 13', 'Building the MVP report and this status PDF, app icons, screen montage', 'Open source, free'],
    ['Git, GitHub, GitHub Actions, GitHub Pages', 'Code history, automatic tests and deploy on every push, hosting the live app', 'Free for public repos'],
    ['Claude Code (Claude Opus 5.5)', 'Design, code, tests and documents', 'Your Claude plan'],
], [58 * mm, 82 * mm, 34 * mm]))

story.append(P('6. What it costs', 'h1'))
story.append(table([
    ['Item', 'Cost'],
    ['GitHub (public repo), Actions and Pages hosting', 'Free'],
    ['Supabase free tier (database, auth)', 'Free for a pilot; one line scans roughly 1,500 coupons a day, far inside the free limits'],
    ['Android tablet, 10 inch', 'About KES 12,000–25,000 each (rough market range, not checked)'],
    ['Bluetooth hand scanner (optional)', 'About KES 3,000–6,000 (rough, not checked)'],
    ['Printing coupons', 'About 1 A4 sheet per 2 bundles: a few shillings per 20 pieces'],
    ['Custom domain (optional)', 'A few hundred to a couple of thousand KES a year'],
], [70 * mm, 104 * mm]))

story.append(CondPageBreak(90 * mm))
story.append(P('7. Every file and where it lives', 'h1'))
story.append(P('<b>Project files folder</b> (shared in this project): linebalance-lite/'))
story.append(table([
    ['File', 'What it is'],
    ['LineBalance-Lite-MVP.pdf', 'Report: architecture, database, screen flow, efficiency maths, code walk-through, one-week paper study, manager dashboard'],
    ['LineBalance-Lite-Status.pdf', 'This document'],
    ['linebalance-lite-code.zip', 'Full code (same as the GitHub repo)'],
    ['code/', 'Unpacked copy of the code'],
], [52 * mm, 122 * mm]))
story.append(Spacer(1, 6))
story.append(P(f'<b>GitHub repo</b> <link href="{REPO}">{REPO}</link>'))
story.append(table([
    ['Path', 'What it is'],
    ['app/', 'The installable app: index.html, css/app.css, js/, vendor/ (QR libraries), sw.js, manifest, icons/'],
    ['app/js/engine.js', 'Efficiency maths, bottleneck detection, rebalance rules and day report, with the formulas in comments'],
    ['app/js/app.js', 'All screens and the scan-to-board path'],
    ['app/js/seed.js', 'Demo line (20 operators, 15 operations) and the shift simulator'],
    ['app/js/config.js', 'Where the Supabase URL, anon key and factory join code go. Empty now, so the app runs on the tablet only.'],
    ['supabase/setup.sql', 'One-paste database setup (schema plus seed). Also split as migrations/001_schema.sql and seed.sql'],
    ['tests/', '14 unit tests, browser walk-through (tests/e2e.browser.mjs), database security check (tests/db/)'],
    ['scripts/', 'Seed-SQL generator, icon builder, MVP report and status PDF builders'],
    ['docs/screenshots/', 'Screens captured by the browser test'],
    ['.github/workflows/pages.yml', 'Runs the tests, then publishes app/ to GitHub Pages on every push to main'],
    ['README.md', 'Run, connect and deploy instructions'],
], [52 * mm, 122 * mm]))

doc = SimpleDocTemplate(OUT, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=18 * mm,
                        title='LineBalance Lite: project status', author='LineBalance Lite')


def page(c, d):
    c.saveState()
    c.setStrokeColor(THREAD)
    c.setLineWidth(2)
    c.setDash(6, 4)
    c.line(18 * mm, 12 * mm, A4[0] - 18 * mm, 12 * mm)
    c.setFont('Sans', 7.5)
    c.setFillColor(GREY)
    c.drawString(18 * mm, 7.5 * mm, 'LineBalance Lite · Project status · 18 December 2026')
    c.drawRightString(A4[0] - 18 * mm, 7.5 * mm, str(d.page))
    c.restoreState()


doc.build(story, onFirstPage=page, onLaterPages=page)
print('wrote', OUT)
