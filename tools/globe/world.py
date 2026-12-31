"""Makes public/data/world.json: towns outside the United States from Natural Earth (public domain, 10m populated places) and
some of the best known sights, placed by the map community's search (OpenStreetMap, ODbL). One question every 1.2 s.
usage: world.py ne_10m_populated_places.geojson out.json"""
import json, sys, time, urllib.parse, urllib.request
SIGHTS = """Western Wall|Jerusalem|Holiest place where Jews pray
Church of the Holy Sepulchre|Jerusalem|Site of the crucifixion and the empty tomb
Dome of the Rock|Jerusalem|Shrine on the Temple Mount, 691
Mount of Olives|Jerusalem|Ridge facing the Old City
Garden of Gethsemane|Jerusalem|Garden at the foot of the Mount of Olives
Church of the Nativity|Bethlehem|Birthplace of Jesus
Basilica of the Annunciation|Nazareth|Church over the home of Mary
Capernaum|Israel|Ruined fishing town on the Sea of Galilee
Mount of Beatitudes|Israel|Hill of the Sermon on the Mount
Masada|Israel|Desert fortress above the Dead Sea
Qasr el Yahud|West Bank|Baptism site on the Jordan
Petra Treasury|Jordan|Al-Khazneh, cut into the rock at the end of the Siq
Petra Monastery|Jordan|Ad Deir, the largest front of Petra, high above the city
Tower of David|Jerusalem|Citadel beside Jaffa Gate
Saint Catherine's Monastery|Sinai|Monastery at the foot of Mount Sinai, 6th century
Great Pyramid of Giza|Egypt|Pyramid of Khufu
Great Sphinx of Giza|Egypt|Limestone statue beside the pyramids
Karnak Temple Complex|Luxor|Temples of ancient Thebes
Colosseum|Rome|Amphitheatre of ancient Rome
Pantheon|Rome|Temple with the great dome
St. Peter's Basilica|Vatican City|Church over the tomb of Saint Peter
Piazza San Marco|Venice|Square of Venice
Leaning Tower of Pisa|Pisa|Bell tower
Duomo di Firenze|Florence|Cathedral with Brunelleschi's dome
Pompei Scavi|Pompei|Roman city buried by Vesuvius
Eiffel Tower|Paris|Iron tower, 1889
Louvre Museum|Paris|Palace and museum
Notre-Dame de Paris|Paris|Gothic cathedral
Mont-Saint-Michel|France|Abbey on a tidal island
Versailles Palace|Versailles|Palace of Louis XIV
Big Ben|London|Clock tower of Westminster
Tower Bridge|London|Bridge over the Thames
Buckingham Palace|London|The King's London home
Stonehenge|England|Prehistoric stone circle
Edinburgh Castle|Edinburgh|Castle on its rock
Sagrada Família|Barcelona|Gaudí's church
Acropolis of Athens|Athens|Citadel with the Parthenon
Hagia Sophia|Istanbul|Great church, now a mosque
Brandenburg Gate|Berlin|City gate
Matterhorn|Zermatt|Mountain
Anne Frank House|Amsterdam|House on the Prinsengracht
Charles Bridge|Prague|Stone bridge over the Vltava
Red Square|Moscow|Square beside the Kremlin
Taj Mahal|Agra|Marble tomb
Angkor Wat|Cambodia|Temple city
Forbidden City|Beijing|Palace of the emperors
Senso-ji|Asakusa, Tokyo|Tokyo's oldest temple
Shibuya Scramble Crossing|Tokyo|Busy crossing
Mount Fuji|Japan|Highest mountain of Japan
Sydney Opera House|Sydney|Opera house on the harbour
Uluru|Australia|Sandstone rock
Machu Picchu|Peru|Inca city in the mountains
Christ the Redeemer|Rio de Janeiro|Statue on Corcovado
Chichén Itzá|Mexico|Maya city
Burj Khalifa|Dubai|Tallest building in the world
Table Mountain|Cape Town|Flat-topped mountain
Trevi Fountain|Rome|Baroque fountain, 1762
Alhambra|Granada|Palace and fortress of the Nasrid kings
Neuschwanstein Castle|Bavaria|Castle of Ludwig II
Fushimi Inari Shrine|Kyoto|Shrine with rows of red gates
Great Wall at Mutianyu|China|Restored wall with watchtowers"""
towns = []
for f in json.load(open(sys.argv[1]))["features"]:
    p = f["properties"]; lon, lat = f["geometry"]["coordinates"]
    if p["ISO_A2"] == "US" or "station" in p["FEATURECLA"].lower() or p["POP_MAX"] <= 0: continue
    c = p["ISO_A2"] if p["ISO_A2"] not in ("-99", None) else {"France": "FR", "Norway": "NO", "Kosovo": "XK"}.get(p["ADM0NAME"], "")
    towns.append([p["NAME"], c, round(lat, 3), round(lon, 3), max(1, round(p["POP_MAX"] / 1000))])
towns.sort(key=lambda t: -t[4])
# What to ask for where the plain name finds something else.
ASK = {"Basilica of the Annunciation": "כנסיית הבשורה, נצרת", "Qasr el Yahud": "Al-Maghtas, Jordan", "Great Sphinx of Giza": "أبو الهول, الجيزة", "Versailles Palace": "Château de Versailles, Versailles, France",
       "Pompei Scavi": "Parco Archeologico di Pompei", "Duomo di Firenze": "Cattedrale di Santa Maria del Fiore", "Colosseum": "Colosseo, Piazza del Colosseo"}
FIXED = {"Petra Treasury": ("JO", 30.322082, 35.451564), "Petra Monastery": ("JO", 30.33818, 35.430917), "Tower of David": ("IL", 31.7761, 35.2281), "Saint Catherine's Monastery": ("EG", 28.55594, 33.97595),
         "Western Wall": ("IL", 31.7768, 35.23431), "Pompei Scavi": ("IT", 40.7497, 14.4869),
         "Trevi Fountain": ("IT", 41.90106, 12.48325), "Alhambra": ("ES", 37.1772, -3.5895), "Neuschwanstein Castle": ("DE", 47.55756, 10.74921), "Fushimi Inari Shrine": ("JP", 34.96716, 135.77424), "Great Wall at Mutianyu": ("CN", 40.43451, 116.5632)}  # not found by the search; the Western Wall is seen from its square
only = set(sys.argv[3].split(";")) if len(sys.argv) > 3 else None
out = []
for line in SIGHTS.split("\n"):
    name, where, note = line.split("|")
    if only and name not in only: continue
    if name in FIXED: out.append([name, *FIXED[name], 0, note]); continue
    q = urllib.parse.urlencode({"q": ASK.get(name) or f"{name}, {where}", "format": "jsonv2", "limit": 1, "addressdetails": 1, "accept-language": "en"})
    try:
        r = json.load(urllib.request.urlopen(urllib.request.Request("https://nominatim.openstreetmap.org/search?" + q, headers={"User-Agent": "atlas-build-script/1.0"}), timeout=15))
        print(name, "|", r[0]["display_name"][:110], r[0]["category"], r[0]["type"]) if r else print("NONE", name)
        if r: out.append([name, r[0]["address"].get("country_code", "").upper(), round(float(r[0]["lat"]), 5), round(float(r[0]["lon"]), 5), 0, note])
    except Exception as e: print("FAILED", name, e)
    time.sleep(1.2)
# Where to stand and what to face, with how far to look up: name|latitude,longitude|latitude,longitude[,degrees]
import os
views = {l.split("|")[0]: [float(v) for v in ",".join(l.strip().split("|")[1:]).split(",")] for l in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "views.txt"))}
for t in out:
    if t[0] in views: t.append(views[t[0]])
json.dump(out + towns, open(sys.argv[2], "w"), ensure_ascii=False, separators=(",", ":"))
print(len(out), len(towns))
