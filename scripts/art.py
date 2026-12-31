"""Draws the cat and the scenes into index.html and 404.html. Standard library only.

python scripts/art.py

Each drawing lands between <!-- art:name --> and <!-- /art -->. The colours are the CSS variables in css/site.css,
so one drawing serves day and night. The cat is the same one as on the GitHub profile (errorboy4O4/errorboy4O4, assets/draw.py).
"""
import itertools, pathlib, re

ROOT = pathlib.Path(__file__).parent.parent
FUR, STRIPE, BIB, PINK, NOSE, INK, IRIS = "#F28C38", "#C9601A", "#FFE9CF", "#F7A8A0", "#E4646A", "#1B1A24", "#FFE36E"
PAPER, LINE, RED, SKIN, SKIN2, TICK, MARK = "#FFF8EC", "#D9CDB8", "#D23B2F", "#A9683F", "#8A5230", "#2C7358", "#FFC933"

# Sansita Black, only the letters of the name: (advance width, outline) at 1000 units.
NAME = {
    "K": (721, "M309 0H45V-660H309ZM459 -660H717L578 -353L731 0H466L328 -334Z"),
    "a": (622, "M228 22Q133 22 69 -14Q5 -50 5 -129Q5 -228 100 -260Q196 -291 344 -291V-378Q344 -421 335 -446Q326 -471 296 -471Q257 -471 244 -444Q230 -418 230 -370Q230 -351 232 -317Q224 -313 204 -311Q185 -309 172 -309Q118 -309 80 -331Q41 -353 41 -398Q41 -475 124 -502Q206 -530 303 -530Q436 -530 510 -490Q584 -449 584 -342V-134Q584 -99 591 -69Q598 -39 615 -10Q597 2 564 8Q532 15 506 15Q396 15 359 -44Q344 -9 309 6Q274 22 228 22ZM344 -148V-241Q287 -241 263 -216Q239 -190 239 -133Q239 -98 252 -74Q264 -51 292 -51Q321 -51 332 -80Q344 -108 344 -148Z"),
    "u": (642, "M597 -134Q597 -99 604 -69Q611 -39 628 -10Q610 2 577 8Q544 15 518 15Q408 15 371 -44Q344 -8 308 7Q273 22 224 22Q148 22 108 -8Q67 -39 52 -94Q38 -150 38 -236V-510H284V-241Q284 -137 288 -98Q293 -59 313 -59Q342 -59 350 -86Q357 -114 357 -162V-510H597Z"),
    "s": (503, "M229 -426Q229 -389 258 -364Q288 -339 350 -306Q397 -282 425 -264Q453 -245 472 -218Q492 -191 492 -156Q492 -60 420 -19Q348 22 232 22Q145 22 76 -4Q6 -29 6 -89Q6 -134 44 -156Q83 -178 136 -178Q150 -178 170 -176Q189 -174 197 -170Q195 -136 195 -117Q195 -77 202 -57Q209 -37 236 -37Q257 -37 270 -54Q282 -70 282 -93Q282 -131 252 -156Q221 -181 160 -212Q113 -236 85 -254Q57 -273 38 -300Q18 -327 18 -362Q18 -452 90 -491Q161 -530 271 -530Q349 -530 420 -509Q492 -488 492 -438Q492 -399 451 -376Q410 -353 362 -353Q315 -353 302 -360L304 -413Q304 -438 296 -454Q287 -471 268 -471Q250 -471 240 -458Q229 -445 229 -426Z"),
    "h": (636, "M285 -601Q285 -517 277 -485Q321 -530 414 -530Q508 -530 553 -484Q598 -437 598 -342V-134Q598 -99 605 -69Q612 -39 629 -10Q611 2 580 8Q548 15 522 15Q444 15 401 -21Q358 -57 358 -131V-346Q358 -382 356 -402Q355 -421 347 -438Q339 -455 321 -455Q299 -455 292 -435Q285 -415 285 -381V-351V0H45V-700L285 -724Z"),
    "i": (323, "M278 -134Q278 -99 285 -69Q292 -39 309 -10Q291 2 260 8Q228 15 202 15Q123 15 80 -21Q38 -57 38 -131V-510H278Z"),
    "k": (621, "M45 0V-700L285 -724V0ZM428 -510H621L499 -316L629 0H375L299 -282Z"),
    "G": (644, "M296 -381Q296 -304 304 -251Q313 -198 340 -164Q366 -129 419 -129Q439 -129 452 -134L443 -303L624 -317V-19Q561 4 500 13Q440 22 366 22Q249 22 170 -24Q90 -70 51 -148Q12 -227 12 -325Q12 -504 108 -592Q203 -680 387 -680Q497 -680 568 -654Q639 -628 639 -551Q639 -489 596 -455Q553 -421 489 -421Q473 -421 437 -423Q442 -452 442 -480Q442 -535 427 -570Q412 -604 371 -604Q296 -604 296 -381Z"),
    "r": (536, "M277 -353V0H37V-510L229 -522L239 -432Q257 -480 296 -505Q336 -530 389 -530Q460 -530 502 -492Q543 -453 543 -383Q543 -322 508 -288Q474 -254 412 -254Q399 -254 378 -256Q357 -259 349 -264Q354 -287 354 -330Q354 -379 346 -409Q337 -439 307 -439Q286 -439 282 -421Q277 -403 277 -353Z"),
}
ids = itertools.count()
MID, END = ' text-anchor="middle"', ' text-anchor="end"'


def tidy(svg):
    return re.sub(r'(fill|stroke)="@(\w+)"', r'\1="var(--\2)"', svg)


def svg(box, body, cls="", extra='aria-hidden="true"'):
    return tidy(f'<svg class="{cls}" viewBox="{box}" {extra}>{body}</svg>')


def words(s, x, y, size, fill=INK, face="b", more=""):
    return f'<text x="{x}" y="{y}" font-size="{size}" class="{face}" fill="{fill}"{more}>{s}</text>'


# The cat

def head():
    out = [f'<path d="M-64 -22L-66 -88Q-64 -97 -56 -91L-14 -58Z" fill="{FUR}"/><path d="M64 -22L66 -88Q64 -97 56 -91L14 -58Z" fill="{FUR}"/>'
           f'<path d="M-55 -42L-57 -76L-30 -56ZM55 -42L57 -76L30 -56Z" fill="{PINK}"/>'
           f'<path d="M0 -64C44 -64 72 -38 74 -2C76 34 46 58 0 58C-46 58 -76 34 -74 -2C-72 -38 -44 -64 0 -64Z" fill="{FUR}"/>'
           f'<path d="M-5 -64H5L3 -36Q0 -32 -3 -36ZM-24 -61L-15 -63L-13 -42Q-16 -38 -19 -42ZM24 -61L15 -63L13 -42Q16 -38 19 -42Z'
           f'M-74 2L-54 6Q-52 9 -55 11L-73 12ZM74 2L54 6Q52 9 55 11L73 12ZM-70 22L-54 21Q-51 23 -54 26L-66 31ZM70 22L54 21Q51 23 54 26L66 31Z" fill="{STRIPE}"/>'
           f'<path d="M0 8C14 8 18 14 26 22C38 34 26 56 0 56C-26 56 -38 34 -26 22C-18 14 -14 8 0 8Z" fill="{BIB}"/>']
    shape = "M-19 -3Q0 -9 19 -3Q18 14 0 15Q-18 14 -19 -3Z"
    for x, turn in ((-34, 6), (34, -6)):
        n = f"eye{next(ids)}"
        out.append(f'<g transform="translate({x} -4) rotate({turn})"><clipPath id="{n}"><path d="{shape}"/></clipPath><path d="{shape}" fill="{IRIS}"/>'
                   f'<g clip-path="url(#{n})"><g class="look"><ellipse class="day" cx="0" cy="3" rx="5.5" ry="13" fill="{INK}"/><ellipse class="night" cx="0" cy="3" rx="11.5" ry="13" fill="{INK}"/><circle cx="4" cy="-1" r="2.6" fill="#fff"/></g></g>'
                   f'<path class="lid" d="M-21 -7Q0 -13 21 -7Q21 17 0 17Q-21 17 -21 -7Z" fill="{FUR}"/>'
                   f'<path d="M-22 -4Q0 -11 22 -4" stroke="{INK}" stroke-width="5" stroke-linecap="round" fill="none"/></g>')
    out.append(f'<path d="M-11 14Q0 9 11 14Q10 22 0 27Q-10 22 -11 14Z" fill="{NOSE}"/>'
               f'<path d="M0 27V33M-15 36Q-6 43 0 33Q6 43 15 36" stroke="{INK}" stroke-width="3.6" stroke-linecap="round" fill="none"/>')
    return f'<g class="face">{"".join(out)}</g>'


def cat():
    """Sitting, turned to the left, looking at you. Feet at y=300, about 300 wide."""
    return (f'<g class="cat"><g class="tail"><path d="M200 284C270 292 300 250 282 206C274 186 290 172 300 178" fill="none" stroke="{FUR}" stroke-width="26" stroke-linecap="round"/>'
            f'<path d="M287 226L271 218M291 252L273 243M276 274L265 258" stroke="{STRIPE}" stroke-width="9"/></g>'
            f'<path d="M66 128C58 190 60 250 62 300H214C240 262 232 196 196 156C178 136 160 122 156 104Z" fill="{FUR}"/>'
            f'<path d="M193 153L170 163Q165 169 172 172L206 171ZM214 188L187 195Q181 201 188 205L222 206Z" fill="{STRIPE}"/>'
            f'<path d="M66 124C58 180 64 220 86 226C112 222 124 176 118 120Z" fill="{BIB}"/>'
            f'<path d="M150 296C138 262 152 230 184 226" fill="none" stroke="{STRIPE}" stroke-width="5" stroke-linecap="round"/>'
            f'<path d="M126 300Q126 281 148 281Q168 281 170 300Z" fill="{BIB}"/>'
            f'<path d="M80 214V300H114V206Z" fill="{FUR}"/><path d="M70 300Q70 281 93 281Q116 281 116 300Z" fill="{BIB}"/>'
            f'<g class="arm"><path d="M94 182L6 162" stroke="{FUR}" stroke-width="32" stroke-linecap="round"/>'
            f'<path d="M-8 159L8 162.5" stroke="{BIB}" stroke-width="33" stroke-linecap="round"/><path d="M40 154L36 184M56 157L52 188" stroke="{STRIPE}" stroke-width="7"/></g>'
            f'<g class="nod"><g transform="translate(112 78)">{head()}</g></g></g>')


def paw(x, y, w=44):
    return (f'<path d="M{x-w/2-2} {y+4}Q{x-w/2-4} {y-26} {x} {y-26}Q{x+w/2+4} {y-26} {x+w/2+2} {y+4}Q{x+w/2} {y+12} {x} {y+12}Q{x-w/2} {y+12} {x-w/2-2} {y+4}Z" fill="{BIB}"/>'
            f'<path d="M{x-7} {y+9}V{y-1}M{x+7} {y+9}V{y-1}" stroke="{LINE}" stroke-width="3" stroke-linecap="round"/>')


def check(x, y, s=1.0, c=TICK):
    return f'<path d="M{x} {y}l{6*s:g} {7*s:g}l{12*s:g} {-15*s:g}" fill="none" stroke="{c}" stroke-width="{4.6*s:g}" stroke-linecap="round" stroke-linejoin="round"/>'


def cross(x, y, r=7):
    return f'<path d="M{x-r} {y-r}l{2*r} {2*r}m0 {-2*r}l{-2*r} {2*r}" stroke="{RED}" stroke-width="4.6" stroke-linecap="round" fill="none"/>'


def bar(x, y, w, h=6, c=LINE):
    return f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="{c}"/>'


# The opening: the cat tests the name, and the name holds

def name(s, x, y, size, cls=""):
    z, at, out = size / 1000, x, []
    for i, c in enumerate(s):
        wide, d = NAME[c]
        if c == "i":  # its dot is the sun by day and the moon at night, and it switches between them
            cx, cy, u = at + 160 * z, y - 683 * z, size / 180
            craters = "".join(f'<circle cx="{cx+a*u:.1f}" cy="{cy+b*u:.1f}" r="{r*u:.1f}" fill="#E9CFAE"/>' for a, b, r in ((-7, -3, 4), (8, 6, 5.5), (5, -10, 2.6)))
            out.append(f'<g class="sun"><circle cx="{cx:.1f}" cy="{cy:.1f}" r="{size*.113:.1f}" fill="@dot"/><g class="night">{craters}</g></g>')
        out.append(f'<g class="letter{f' {cls} g{i}' if cls else ''}" style="transform-origin:{at+6:.0f}px {y}px"><path fill="@name" transform="translate({at:.1f} {y}) scale({z:g})" d="{d}"/></g>')
        at += wide * z
    return "".join(out), at


def hero():
    floor = 386
    a, _ = name("Kaushik", 0, 172, 180)
    b, end = name("Gaur", 0, floor, 180, "gaur")
    return svg("8 14 766 372", f'{a}{b}<g class="tester" transform="translate({end+30:.0f} {floor-219}) scale(.73)">{cat()}</g>', "name")


# The five scenes. Every one has four steps; "f2" shows from step 2 on, "o2" only on step 2.

def scene(body):
    return svg("0 0 372 336", body, "scene")


def slab(y, h, c):
    return f'<rect x="-1200" y="{y}" width="2800" height="{h}" fill="{c}"/>'


def support():
    rows = "".join(f'<rect x="127" y="{y-15}" width="17" height="17" fill="none" stroke="{LINE}" stroke-width="3"/>{words(t, 156, y, 21, face="m")}<g class="f{n}">{check(128, y-7)}</g>'
                   for n, y, t in ((2, 134, "Order found"), (3, 168, "Policy checked")))
    slip = (f'<g transform="rotate(-4 217 193)"><rect x="110" y="62" width="214" height="262" fill="{PAPER}"/>{words("Refund request", 126, 97, 22)}{rows}'
            f'{bar(150, 272, 132)}{bar(150, 289, 96)}'
            f'<g class="stamp"><g transform="rotate(-7 230 218)"><rect x="150" y="190" width="156" height="56" fill="{PAPER}" stroke="{RED}" stroke-width="5"/>{words("Approved", 228, 228, 28, RED, "d", MID)}</g></g></g>')
    hand = (f'<g transform="translate(52 -48)"><g class="hand"><path d="M336 28L1400 -80V206L336 100Z" fill="@shelf"/>'
            f'<rect x="232" y="138" width="92" height="20" fill="{INK}"/><path d="M262 138Q266 116 262 96H294Q290 116 294 138Z" fill="{RED}"/>'
            f'<path d="M250 62Q250 44 270 44L352 40V92L296 104Q252 108 250 88Z" fill="{SKIN}"/>'
            f'<path d="M252 62H292M251 78H290M258 94H290" stroke="{SKIN2}" stroke-width="3.5" stroke-linecap="round"/><path d="M300 44Q288 24 270 30Q262 36 274 50L300 62Z" fill="{SKIN}"/></g></g>')
    return scene(f'{slip}<g transform="translate(84 262) scale(.92)">{head()}</g>{slab(318, 18, INK)}{paw(178, 318)}{hand}')


def teacher():
    curve = lambda i: f"M52 {212+i*24}Q110 {200+i*24} 166 {212+i*24}"
    lines = "".join(f'<path d="{curve(i)}" stroke="#8B8272" stroke-width="5" fill="none"/>' for i in range(4))
    marks = "".join(f'<path class="mark m{i}" d="{curve(i)}" pathLength="1" stroke="{MARK}" stroke-width="13" fill="none"/>' for i in range(3))
    marks += f'<path class="weak f3" d="{curve(3)}" stroke="{RED}" stroke-width="13" fill="none" opacity=".55"/>'
    grey = f'<g class="o1">{"".join(bar(202, 214+i*22, w) for i, w in enumerate((120, 104, 116, 78)))}</g>'
    stage = f'<g class="o2">{words("Stage 10 of 10", 200, 226, 17, RED, "b", " id=" + chr(34) + "stage" + chr(34))}<text class="d" fill="{INK}" font-size="20" id="stage-name"><tspan x="200" y="254">Publishing</tspan><tspan x="200" y="277"></tspan></text></g>'
    score = f'<g class="o3">{check(202, 230)}{words("Similar", 230, 237, 20)}<path d="M203 280v-24l22 7l-22 7" fill="{RED}" stroke="{RED}" stroke-width="4" stroke-linejoin="round"/>{words("Flagged", 234, 276, 20)}</g>'
    done = "".join(words(t, 200, 224 + i * 30, 19) + check(314, 219 + i * 30, .8) for i, t in enumerate(("Lesson plan", "Teacher guide", "Assessment")))
    return scene(f'<g transform="translate(186 112) scale(1.16)">{head()}</g>'
                 f'<path d="M22 186L186 204L350 186V318H22Z" fill="{RED}"/><path d="M34 182Q110 164 186 192Q262 164 338 182V302Q262 288 186 312Q110 288 34 302Z" fill="{PAPER}"/>'
                 f'<path d="M186 192V312" stroke="{LINE}" stroke-width="4"/>{marks}{lines}{grey}{stage}{score}<g class="f4">{done}</g>{paw(70, 188)}{paw(302, 188)}')


def research():
    pile = "".join(f'<rect x="{50+i*6}" y="{74+i*30}" width="128" height="{148-i*30}" fill="{PAPER}" stroke="{LINE}" stroke-width="2"/>{words(t, 60+i*6, 95+i*30, 17.5)}' for i, t in enumerate(("Wrong company", "Old news", "Figures clash")))
    pile += bar(72, 172, 96) + bar(72, 188, 78) + bar(72, 204, 90)
    fact = (f'<g class="fact"><rect x="58" y="110" width="132" height="112" fill="{PAPER}" stroke="{LINE}" stroke-width="2"/>{words("Fact", 70, 134, 19)}{bar(70, 146, 92)}'
            f'<rect x="66" y="162" width="106" height="18" fill="{MARK}"/>{bar(70, 168, 98, 6, "#8B8272")}<g class="nomatch">{words("No match", 70, 206, 19, RED)}{cross(168, 200, 6)}</g></g>')
    brief = (f'<g class="f4"><rect x="52" y="66" width="136" height="156" fill="{PAPER}" stroke="{LINE}" stroke-width="2"/>{words("Brief", 66, 96, 24, face="d")}'
             + "".join(f'{bar(66, 114+i*32, w)}{bar(66, 126+i*32, w-22)}{words(tag, 140, 126+i*32, 17, TICK)}{check(164, 119+i*32, .75)}' for i, (w, tag) in enumerate(((66, "S1"), (62, "S4"), (66, "S2")))) + "</g>")
    return scene(f'<g class="pile">{pile}</g>{brief}{slab(222, 22, INK).replace("-1200", "30")}<path d="M58 244H76V336H58ZM336 244H354V336H336Z" fill="{INK}"/>'
                 f'<g transform="translate(180 42) scale(.6)">{cat()}</g>{fact}')


def dineflow():
    roles = "".join(f'<g class="role {r.lower()}"><path d="M{47+i*92.6:.0f} -900V26" stroke="{PAPER}" stroke-width="4"/><rect class="tag" x="{6+i*92.6:.0f}" y="22" width="82" height="38"/>{words(r, f"{47+i*92.6:.0f}", 48, 20, INK, "b", MID)}</g>' for i, r in enumerate(("Guest", "Manager", "Chef", "Waiter")))
    rice = "".join(f'<circle cx="{x}" cy="{y}" r="{r}" fill="{c}"/>' for x, y, r, c in (
        (218, 230, 9, "#B8461F"), (246, 219, 11, "#B8461F"), (276, 229, 9, "#B8461F"), (232, 221, 4.5, TICK), (262, 222, 4.5, TICK), (290, 236, 4.5, TICK), (204, 238, 4, TICK)))
    plate = '<rect x="150" y="248" width="196" height="12" rx="6" fill="#AEBAC4"/>'
    dish = (f'<g class="dish"><path class="steam" d="M222 178q-10 -14 0 -26t0 -26M250 172q-10 -14 0 -26t0 -26M278 178q-10 -14 0 -26t0 -26" fill="none" stroke="{PAPER}" stroke-width="6" stroke-linecap="round"/>'
            f'<path d="M176 250Q186 204 248 204Q310 204 320 250Z" fill="#F6B73C"/>{rice}'
            f'<g class="dome"><path d="M170 252Q172 158 248 156Q324 158 326 252Z" fill="#DDE4EA"/><path d="M190 238Q194 184 232 172" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/><circle cx="248" cy="148" r="12" fill="#AEBAC4"/></g>{plate}</g>')
    corner = lambda x, y: f'<path d="M{x} {y}h24v24h-24ZM{x+6} {y+6}v12h12v-12Z" fill="{INK}" fill-rule="evenodd"/>'
    dots = "".join(f'<rect x="{214+a*6}" y="{140+b*6}" width="6" height="6" fill="{INK}"/>' for a, b in ((5, 0), (6, 2), (5, 3), (0, 5), (2, 5), (4, 5), (6, 5), (8, 5), (10, 5), (1, 6), (5, 6), (7, 6), (9, 6), (5, 7), (8, 7), (10, 8), (6, 8), (5, 9), (7, 10), (9, 10), (10, 10)))
    code = (f'<g class="o2"><rect x="200" y="126" width="94" height="134" fill="{PAPER}"/>{corner(214, 140)}{corner(256, 140)}{corner(214, 182)}{dots}{words("Order", 212, 240, 20)}{check(264, 234)}</g>')
    bill = (f'<g class="o4"><rect x="194" y="112" width="112" height="148" fill="{PAPER}"/>{words("Bill", 208, 142, 24, face="d")}'
            + "".join(bar(208, 158 + i * 17, 46) + bar(272, 158 + i * 17, 20) for i in range(3)) + f'<path d="M208 212H292" stroke="{INK}" stroke-width="3"/>{words("Closed", 208, 240, 20)}{check(274, 234)}</g>')
    return scene(f'{roles}<g transform="translate(94 188) scale(1.02)">{head()}</g>{dish}{code}{bill}{slab(260, 76, PAPER)}'
                 + "".join(f'<rect x="{x}" y="260" width="31" height="76" fill="{RED}"/>' for x in range(-1240, 1600, 62)) + paw(46, 266) + paw(134, 266))


MONTHS = [750, 1653, 2546, 2303, 3546, 3135, 3872, 4193, 4150, 4478, 7289, 5513, 7069, 6555, 7003, 6798, 6749, 6099, 6159, 6351]  # delivered orders, January 2017 to August 2018
STATES = [("São", "Paulo", 39145), ("Rio de", "Janeiro", 11913), ("Minas", "Gerais", 10998), ("Rest of", "Brazil", 31302)]  # customers


def orders():
    base = 288
    names = "January February March April May June July August September October November December".split()
    bars = "".join(f'<g class="month" data-say="{names[i % 12]} {2017 + i // 12}: {v:,} orders"><rect class="hit" x="{18+i*16.8:.1f}" y="70" width="16.8" height="218" fill="transparent"/>'
                   f'<rect class="tower" x="{18+i*16.8:.1f}" y="{base-v/7289*176:.1f}" width="17.5" height="{v/7289*176:.1f}" fill="@name" style="--flat:{112/(v/7289*176):.3f}"/></g>' for i, v in enumerate(MONTHS))
    people = "".join(f'<circle cx="{172+i%10*19.6:.1f}" cy="{98+i//10*19.6:.1f}" r="7.6" fill="{"@fact" if i < 3 else "@name"}"/>' for i in range(100))
    states = "".join(f'<rect x="{22+i*84}" y="{base-v/39145*158:.1f}" width="76" height="{v/39145*158:.1f}" fill="@name"/>{words(f"{v:,}", 60+i*84, f"{base-v/39145*158+24:.1f}", 20, "@sky", "b", MID)}'
                     f'{words(a, 60+i*84, 307, 17, BIB, "b", MID)}{words(b, 60+i*84, 325, 17, BIB, "b", MID)}' for i, (a, b, v) in enumerate(STATES))
    says = "".join(f'<g class="o{n}">{words(t, 18, 40, 34, "@name", "d")}{words(u, 18, 63, 19, "@name", "b", more)}</g>' for n, t, u, more in (
        (1, "96,478", "delivered orders", ""), (2, "By month", "November 2017: 7,289 orders", ' id="month"'), (3, "3 in 100", "customers ordered more than once", ""), (4, "By state", "customers in each", "")))
    return scene(f'<g class="peek"><g transform="scale(.8)">{head()}</g></g><g class="bars">{bars}</g><g class="o3">{people}</g>{slab(base, 48, "@shelf")}'
                 f'<g class="o2">{words("January 2017", 18, 317, 18, BIB)}{words("August 2018", 354, 317, 18, BIB, "b", END)}</g><g class="o4">{states}</g>{says}')


def lost():
    return svg("0 0 372 250", f'<g transform="translate(150 128) scale(1.16)">{head()}</g><rect x="-1200" y="200" width="2800" height="60" fill="@shelf"/>{paw(80, 204)}{paw(220, 204)}', "scene")


ART = dict(hero=hero, support=support, teacher=teacher, research=research, dineflow=dineflow, orders=orders, lost=lost,
           contact=lambda: svg("-14 -20 336 320", cat(), "sitter"),
           icon=lambda: head())


def main():
    for page in ("index.html", "404.html"):
        path = ROOT / page
        html = path.read_text("utf8")
        html = re.sub(r"(<!-- art:(\w+) -->).*?(<!-- /art -->)", lambda m: m[1] + ART[m[2]]() + m[3], html, flags=re.S)
        path.write_text(html, "utf8", newline="\n")
    face = re.sub(r'<ellipse class="night"[^>]*/>|<path class="lid"[^>]*/>', "", head())
    (ROOT / "assets/icon.svg").write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#1F4D3D"/><g transform="translate(32 38) scale(.37)">{face}</g></svg>\n', "utf8", newline="\n")


if __name__ == "__main__":
    main()
