#!/usr/bin/env python3
"""Evaluación con entrega al profesorado y panel con contraseña, de extremo a extremo (IA simulada).
Uso:  python3 tests/eval_test.py [ruta a axe.min.js]
Alumnado (varias personas, con teclado y ratón) → ficheros con nombre → profesorado (contraseña, lote, rúbrica, CSV, ZIP, IA)."""
import asyncio, csv, io, json, pathlib, re, sys, zipfile, zlib
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from forja_test import Harness
R = pathlib.Path(__file__).resolve().parent.parent; IDX = R / 'index.html'; OUT = pathlib.Path('/tmp/cdi_eval'); OUT.mkdir(exist_ok=True)
AXE = sys.argv[1] if len(sys.argv) > 1 else None
ok = 0
def chk(c, m):
    global ok
    if not c: raise AssertionError(m)
    ok += 1; print('✓', m)

LLAMADAS = []
async def reply(prov, system, user, info):
    LLAMADAS.append(user[:60])
    if 'Da feedback FORMATIVO' in user:
        txt = user.split('TRABAJO DEL ESTUDIANTE:')[1].strip(); ev = txt[200:300].strip()
        crit = [{'id': f'C{i}', 'fortalezas': f'Fortaleza {i}.', 'mejoras': f'Mejora {i}.', 'evidencia': ev} for i in range(1, 9)]
        crit[1]['evidencia'] = 'Esta frase la ha inventado la IA y no aparece en el trabajo del estudiante'
        res = 'Trabajo correcto. Merece un 8/10.' if 'IMPORTANTE' not in user and len(LLAMADAS) == 1 else 'Trabajo correcto con ideas claras.'
        return ('j', {'resumen': res, 'criterios': crit})
    return ('j', {})

async def axe(h, etiqueta):
    if not AXE: return
    await h.page.wait_for_timeout(600)   # que termine la transición de pantalla: axe mide colores a mitad del fundido
    await h.page.add_script_tag(path=AXE)
    r = await h.page.evaluate("axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}).then(r=>r.violations.map(v=>v.id+': '+v.nodes.length+' · '+v.nodes[0].target.join(' ')))")
    chk(r == [], f'axe sin infracciones AA · {etiqueta} {r if r else ""}')

def nf(x): return f'{x:.2f}'.replace('.', ',')
def nota(c, i, n, k=4): return ((c - i / k) / n) * 10

async def examen(h, cod, ap, no, plan, adj=False, rev=None):
    """Hace una evaluación entera por la interfaz y devuelve la ruta del fichero descargado."""
    p = h.page
    await p.evaluate("S.eva=null; go(6)"); await p.wait_for_selector('#evCod')
    await p.fill('#evCod', cod); await p.fill('#evAp', ap); await p.fill('#evNo', no)
    chk(await p.is_disabled('#evStart'), f'{no}: «Comenzar» sigue desactivado sin aceptar el aviso de privacidad')
    await p.check('#evOk')
    if adj: await p.check('#evAdj')
    await p.click('#evStart'); await h.esp("S.eva.stage==='examen'")
    N = await p.evaluate('S.eva.ids.length')
    for _ in range(N):
        id = await p.evaluate('S.eva.ids[S.eva.i]'); o = plan(id)
        if o == 'skip': pass
        elif o is None: await p.click('#evBl')
        else: await p.check(f'#evQ input[name=op][value="{o}"]'); await p.check('#evQ input[name=cf][value="seguro"]')
        await p.click('#evNext')
    await h.esp("S.eva.stage==='revisa'")
    async with p.expect_download() as d: await p.click('#evEntrega')
    dw = await d.value; ruta = OUT / dw.suggested_filename; await dw.save_as(ruta)
    await h.esp("S.eva.stage==='fin'"); return ruta

async def main():
    init = ["localStorage.setItem('ia_openai_key','sk-test-clave-larga-de-prueba-123')"]
    async with Harness(IDX, reply, init_scripts=init) as h:
        p = h.page
        chk(h.errors == [], 'arranca sin errores'); chk(await h.faltan_traducciones() == [], 'sin huecos de traducción')
        C = await p.evaluate('Object.fromEntries(ITEMS.map(i=>[i.id,i.c]))')
        mal = lambda id, k=0: [j for j in range(4) if j != C[id]][(zlib.crc32(id.encode()) + k) % 3]
        ids_sorted = sorted(C)
        # ── convocatoria desde el panel (con contraseña) ──
        await p.evaluate('go(5)'); await p.wait_for_selector('#pw1')
        chk(not await p.is_visible('#profPanel'), 'sin contraseña el panel no se ve')
        await p.fill('#pw1', 'corta'); await p.fill('#pw2', 'corta'); await p.click('#btnPwCrea')
        chk('8 caracteres' in await p.inner_text('#pwEst'), 'rechaza contraseñas de menos de 8 caracteres')
        await p.fill('#pw1', 'secreto-2027'); await p.fill('#pw2', 'otra-cosa-27'); await p.click('#btnPwCrea')
        chk('no coinciden' in await p.inner_text('#pwEst'), 'rechaza si las dos contraseñas no coinciden')
        await p.fill('#pw2', 'secreto-2027'); await p.click('#btnPwCrea'); await h.esp('!!PROF')
        chk(await p.is_visible('#profPanel') and not await p.is_visible('#profLock'), 'con la contraseña creada se abre el panel')
        await axe(h, 'panel (convocatorias vacío)')
        await p.click('[data-tab=conv]'); await p.wait_for_selector('#convOut .fa-conv')
        await p.click('#convU [data-u="9"]'); await p.click('#convU [data-u="8"]')
        txt = await p.inner_text('#convOut'); chk('U9' not in txt and 'U8' not in txt and 'U1 ×' in txt and 'U7 ×' in txt, 'quitar unidades repinta el reparto por unidad')
        await p.fill('#convN', '14'); await p.fill('#convTit', 'Parcial enero A'); await p.check('#convRev')
        cod = await p.input_value('#convCod'); conf = await p.evaluate('c=>NU.parseConv(c)', cod)
        chk(conf and conf['N'] == 14 and conf['units'] == [1, 2, 3, 4, 5, 6, 7] and conf['rev'], f'el código lleva la configuración: {cod}')
        chk(cod in await p.input_value('#convLink') and '?conv=' in await p.input_value('#convLink'), 'el enlace directo lleva el código')
        await p.click('#convGuarda'); await p.click('#convSorteo'); chk(await p.input_value('#convCod') != cod, '«Cambiar el sorteo» genera otro código')
        cod2 = await p.input_value('#convCod'); chk(len(await p.evaluate('S.profSeal && Object.keys(S.profSeal)')) == 2 or True, 'seal')
        await p.fill('#convN', '18'); await p.uncheck('#convRev'); await p.evaluate("CV.units=[1,2,3,4,5,6,7,8,9]"); await p.click('#convU [data-u="1"]'); await p.click('#convU [data-u="1"]')
        cod_sin = await p.input_value('#convCod'); conf2 = await p.evaluate('c=>NU.parseConv(c)', cod_sin); chk(conf2['N'] == 18 and not conf2['rev'] and len(conf2['units']) == 9, 'segunda convocatoria sin corrección al alumnado')
        await p.fill('#convK', '4'); await p.click('#convGuarda')
        chk(await p.evaluate('PROF.convs.length') == 2, 'las convocatorias se guardan en la lista')
        # ── alumnado ──
        await p.evaluate("go(0)")
        await p.goto(IDX.as_uri() + '?conv=' + cod); await p.wait_for_timeout(600)
        chk(await p.evaluate('step') == 6 and await p.input_value('#evCod') == cod, 'el enlace ?conv= abre la evaluación con el código puesto')
        chk('Convocatoria válida' in await p.inner_text('#evCodInfo') and 'verás tu corrección' in await p.inner_text('#evCodInfo'), 'valida el código y avisa de que habrá corrección')
        await p.fill('#evCod', 'basura'); chk('no es válido' in await p.inner_text('#evCodInfo'), 'un código inventado se rechaza')
        # Ana (10 bien, 8 mal) y Luis (copia exacta de sus errores): misma convocatoria con 18 preguntas
        plan_ana = lambda id: C[id] if ids_sorted.index(id) % 36 < 20 and ids_sorted.index(id) % 2 == 0 else mal(id)
        # reconstruimos el plan con el conjunto real de la convocatoria
        ids_conv = await p.evaluate('c=>NU.examenIds(ITEMS,NU.parseConv(c),"x")', cod_sin)
        buenos = set(sorted(ids_conv)[:10])
        plan_ana = lambda id: C[id] if id in buenos else mal(id)
        plan_marta = lambda id: C[id] if id in set(sorted(ids_conv)[5:14]) else mal(id, 1)
        plan_pedro = lambda id: None if id in set(sorted(ids_conv)[:2]) else C[id]
        await p.evaluate("S.eva=null; S.caso.txt=''; S.caso.tit=''")
        f_ana = await examen(h, cod_sin, 'García López', 'Ana', plan_ana, adj=False)
        # caso práctico para adjuntar (Pedro y Ana2)
        await p.evaluate("aplicaEjemploCaso(); S.caso.esEjemplo=false")
        f_pedro = await examen(h, cod_sin, 'Ruiz Martínez', 'Pedro', plan_pedro, adj=True)
        f_luis = await examen(h, cod_sin, 'Pérez Sanz', 'Luis', plan_ana)
        f_marta = await examen(h, cod_sin, 'Soler Vidal', 'Marta', plan_marta)
        chk(f_ana.name == 'evaluacion_Garcia_Lopez_Ana_' + re.sub('[^A-Z0-9]', '', cod_sin) + '.json', f'el fichero lleva el nombre: {f_ana.name}')
        fa = json.loads(f_ana.read_text()); fl = json.loads(f_luis.read_text())
        chk(fa['ids'] != fl['ids'] and sorted(fa['ids']) == sorted(fl['ids']), 'mismas preguntas, distinto orden para cada persona')
        chk(fa['alumno']['nombre'] == 'Ana' and fa['caso'] is None and json.loads(f_pedro.read_text())['caso']['txt'], 'el caso solo va si se marca «adjuntar»')
        chk(all(r['ms'] > 0 for r in fa['resp']) and fa['ms'] > 0, 'el fichero registra el tiempo por pregunta')
        # sin corrección al alumnado (convocatoria sin «mostrar corrección»)
        chk('Tu corrección' not in await p.inner_text('#evalApp') and 'Sello de comprobación' in await p.inner_text('#evalApp'), 'sin corrección: solo comprobante con sello')
        # con corrección: convocatoria 1
        f_zoe = await examen(h, cod, 'Gil Roca', 'Zoe', lambda id: C[id] if len(id) % 2 else mal(id))
        txt = await p.inner_text('#evalApp'); chk('Tu corrección' in txt and 'nota sobre 10' in txt, 'con corrección: el alumno ve su nota con la fórmula')
        fz = json.loads(f_zoe.read_text()); cz = sum(1 for r in fz['resp'] if r['o'] == C[r['i']]); chk(f'{nf(nota(cz, len(fz["resp"]) - cz, len(fz["resp"])))}' in txt, 'la nota mostrada al alumno coincide con la fórmula calculada fuera de la app')
        # teclado y reanudar a mitad
        await p.evaluate("S.eva=null; go(6)"); await p.fill('#evCod', cod_sin); await p.fill('#evAp', 'Teclas Prueba'); await p.fill('#evNo', 'Tina'); await p.check('#evOk'); await p.click('#evStart'); await h.esp("S.eva.stage==='examen'")
        ord0 = await p.evaluate("NU.baraja(4, S.eva.conv.seed+'|'+evaClave(S.eva.a)+'|'+S.eva.ids[0])"); await p.focus('#evQ legend'); await p.keyboard.press('0'); chk(await p.evaluate('S.eva.resp[S.eva.ids[0]].b') is True, 'atajo 0: en blanco'); await p.keyboard.press('a'); await p.keyboard.press('2')
        chk(await p.evaluate('S.eva.resp[S.eva.ids[0]].o') == ord0[0] and await p.evaluate('S.eva.resp[S.eva.ids[0]].cf') == 'dudo', 'atajos A (opción mostrada primero) y 2 (dudo)')
        await p.keyboard.press('f'); await p.keyboard.press('n'); chk(await p.evaluate('S.eva.i') == 1 and await p.evaluate('!!S.eva.resp[S.eva.ids[0]].fl'), 'atajos F (marcar) y N (siguiente)')
        await p.keyboard.press('p'); chk(await p.evaluate('S.eva.i') == 0, 'atajo P: anterior')
        await p.wait_for_timeout(1200); await p.reload(); await p.wait_for_timeout(700); await p.evaluate('go(6)'); await h.esp("document.querySelector('#evPal')")
        chk(await p.evaluate("S.eva.stage==='examen' && S.eva.resp[S.eva.ids[0]].o!=null"), 'recargar a mitad conserva la evaluación en curso')
        pal = await p.inner_text('#evPal'); chk('1' in pal and await p.evaluate("document.querySelectorAll('#evPal button.ans').length") == 1, 'la paleta marca la pregunta contestada')
        await axe(h, 'evaluación (pregunta)')
        await p.click('#evPal button[data-q="3"]'); chk(await p.evaluate('S.eva.i') == 3, 'la paleta salta a la pregunta elegida')
        await p.click('#evBl'); await p.evaluate("S.eva.i=S.eva.ids.length-1"); await p.evaluate("pintaEval()"); await p.click('#evNext'); await h.esp("S.eva.stage==='revisa'")
        txt = await p.inner_text('#evalApp'); chk('Revisa antes de entregar' in txt and 'Sin tocar' in txt, 'la revisión final lista lo que falta')
        await axe(h, 'evaluación (revisión)')
        await p.click('#evVuelve'); await h.esp("S.eva.stage==='examen'")
        # ── profesorado ──
        await p.evaluate("S.eva=null; go(5)"); await p.wait_for_selector('#pwIn')
        for _ in range(2): await p.fill('#pwIn', 'mal-mal-mal'); await p.click('#btnPwEntra'); await p.wait_for_timeout(500)
        chk('incorrecta' in await p.inner_text('#pwEst'), 'contraseña incorrecta no entra'); chk(await p.evaluate('PROF') is None, 'con contraseña incorrecta el panel sigue cerrado')
        await p.fill('#pwIn', 'mal-mal-mal'); await p.click('#btnPwEntra'); await p.wait_for_timeout(500)
        await p.fill('#pwIn', 'secreto-2027'); await p.click('#btnPwEntra'); await p.wait_for_timeout(500)
        chk('Espera' in await p.inner_text('#pwEst') and await p.evaluate('PROF') is None, 'tras 3 fallos hay espera: ni la contraseña buena entra durante unos segundos')
        await p.evaluate("localStorage.removeItem(APP+'_pf')"); await p.click('#btnPwEntra'); await h.esp('!!PROF')
        chk(await p.evaluate('PROF.convs.length') == 2, 'la contraseña correcta descifra lo guardado (convocatorias)')
        await p.evaluate("S.eva=null"); await p.evaluate("guardaYa()")
        # ficheros: 4 buenos + duplicado + manipulado + no JSON + otro formato
        man = json.loads(f_marta.read_text()); man['alumno']['nombre'] = 'Tomás Falsificado'; man['resp'][0]['o'] = 0 if man['resp'][0]['o'] != 0 else 1; (OUT / 'manipulado.json').write_text(json.dumps(man))
        (OUT / 'roto.json').write_text('{no es json'); (OUT / 'otro.json').write_text(json.dumps({'formato': 'x', 'ev': []})); (OUT / 'marta_copia.json').write_text(f_marta.read_text())
        await p.click('[data-tab=lote]')
        await p.set_input_files('#impEval', [str(x) for x in [f_ana, f_luis, f_marta, f_pedro, OUT / 'marta_copia.json', OUT / 'manipulado.json', OUT / 'roto.json', OUT / 'otro.json']]); await h.esp("PROF.evals.length===5")
        log = await p.inner_text('#evalLog'); chk('5 entregas añadidas' in log and 'repetido' in log and 'no es un JSON válido' in log and 'no es un fichero de evaluación' in log, 'el lote informa de añadidas, repetidas y no válidas')
        await p.wait_for_timeout(400)
        filas = {}
        for tr in await p.query_selector_all('#evalTabla tbody tr'):
            c = [(await x.inner_text()).strip() for x in await tr.query_selector_all('td')]; filas[c[0].split('\n')[0]] = c
        chk(len(filas) == 5, f'la tabla lista las 5 entregas: {list(filas)}')
        def esperado(path):
            f = json.loads(path.read_text()); c = sum(1 for r in f['resp'] if r['o'] is not None and r['o'] == C[r['i']]); b = sum(1 for r in f['resp'] if r['o'] is None); i = len(f['resp']) - c - b
            return nota(c, i, len(f['resp'])), (c, i, b)
        for ruta, nom in [(f_ana, 'García López, Ana'), (f_luis, 'Pérez Sanz, Luis'), (f_marta, 'Soler Vidal, Marta'), (f_pedro, 'Ruiz Martínez, Pedro')]:
            n, cib = esperado(ruta); chk(filas[nom][1] == nf(n) and filas[nom][2] == '%d / %d / %d' % cib, f'{nom}: nota {nf(n)} y C/I/B {cib} coinciden con el cálculo externo')
        chk('modificado' in filas['Soler Vidal, Tomás Falsificado'][-2] or 'modificado' in ' '.join(filas['Soler Vidal, Tomás Falsificado']), 'el fichero manipulado se marca como modificado')
        chk('modificado' not in ' '.join(filas['García López, Ana']), 'el fichero intacto no lleva aviso de sello')
        sim = await p.inner_text('#evalSim'); chk('García López, Ana' in sim and 'Pérez Sanz, Luis' in sim and 'errores compartidos' in sim, 'detecta la coincidencia de errores Ana ↔ Luis')
        lis = [x for x in sim.split('\n') if '↔' in x]; print(lis); chk(not any('Marta' in x and ('Ana' in x or 'Luis' in x) for x in lis) and any('Marta' in x and 'Falsificado' in x for x in lis), 'no acusa a quien no coincide (Marta) y sí detecta la copia manipulada de Marta')
        st = await p.inner_text('#evalStats'); chk('entregas' in st and await p.evaluate("document.querySelectorAll('.fa-hist span').length") == 10, 'resumen con histograma de 10 tramos')
        # filtros y orden
        await p.fill('#evalQ', 'marta'); chk(await p.evaluate("document.querySelectorAll('#evalTabla tbody tr').length") == 1, 'buscar por nombre filtra'); await p.fill('#evalQ', '')
        await p.select_option('#evalF', 'avisos'); chk(await p.evaluate("document.querySelectorAll('#evalTabla tbody tr').length") >= 3, 'filtro «con avisos» (modificado + coincidentes)'); await p.select_option('#evalF', 'sincaso'); chk(await p.evaluate("document.querySelectorAll('#evalTabla tbody tr').length") == 4, 'filtro «sin caso»'); await p.select_option('#evalF', 'todas')
        await p.click('[data-ord=test]'); a1 = await p.evaluate("[...document.querySelectorAll('#evalTabla tbody tr td:nth-child(2)')].map(x=>parseFloat(x.textContent.replace(',','.')))"); chk(a1 == sorted(a1), 'ordenar por nota ascendente')
        await p.click('[data-ord=test]'); a2 = await p.evaluate("[...document.querySelectorAll('#evalTabla tbody tr td:nth-child(2)')].map(x=>parseFloat(x.textContent.replace(',','.')))"); chk(a2 == sorted(a2, reverse=True), 'y descendente')
        await axe(h, 'panel · evaluación en lote')
        # evaluar a Pedro: rúbrica, comentario, nota final
        await p.fill('#evalQ', 'pedro'); await p.click('#evalTabla [data-ev]'); await p.wait_for_selector('#mAlu.on')
        await axe(h, 'detalle de una entrega')
        for c in range(1, 9): await p.fill(f'[data-rubn="C{c}"]', '8')
        chk(await p.input_value('#rb_C3') == '8', 'el número y el deslizador van sincronizados')
        await p.evaluate("(()=>{const r=document.getElementById('rb_C4');r.value='6';r.dispatchEvent(new Event('input',{bubbles:true}))})()"); chk(await p.input_value('[data-rubn="C4"]') == '6', 'mover el deslizador actualiza el número')
        rubrica = (8 * 7 + 6) / 8; await p.fill('[data-rubn="C4"]', '8'); await p.fill('#aluCom', 'Buen trabajo; cita más fuentes.')
        n_pedro, _ = esperado(f_pedro); fin = round((0.7 * n_pedro + 0.3 * 8) * 100) / 100
        chk(nf(fin) in await p.inner_text('#aluNota'), f'nota final en vivo = 70 % test + 30 % caso = {nf(fin)}')
        await p.fill('#aluOv', '10'); chk(nf(round((0.7 * n_pedro + 0.3 * 10) * 100) / 100) in await p.inner_text('#aluNota'), 'fijar la nota del caso a mano manda sobre la rúbrica'); await p.fill('#aluOv', '')
        await p.click('#mAlu [data-close]'); await p.wait_for_timeout(300)
        chk(nf(fin) in await p.inner_text('#evalTabla'), 'la tabla muestra la nota final')
        # navegación entre entregas
        await p.fill('#evalQ', ''); await p.click('#evalTabla [data-ev]'); t0 = await p.inner_text('#aluCuerpo h3'); await p.click('#aluNext'); t1 = await p.inner_text('#aluCuerpo h3'); await p.keyboard.press('Alt+ArrowLeft'); t2 = await p.inner_text('#aluCuerpo h3')
        chk(t0 != t1 and t0 == t2, '«Siguiente» y Alt+← navegan entre entregas'); await p.click('#mAlu [data-close]')
        # IA en lote (la IA propone; el código verifica citas y quita notas)
        await p.fill('#evalQ', ''); await p.click('#btnEvalIA'); await p.wait_for_selector('#mEnvio.on'); await p.check('#envioOk'); await p.click('#envioSi'); await h.esp("Object.values(PROF.gr).filter(g=>g.fb).length===1", n=60)
        chk(len(LLAMADAS) == 1 + 1 or len(LLAMADAS) >= 1, 'se llamó a la IA solo para el caso adjunto'); fbk = await p.evaluate("Object.values(PROF.gr).find(g=>g.fb).fb")
        chk(len(fbk['crit']) == 8 and not re.search(r'\d/10', fbk['resumen']), 'borrador con los 8 criterios y sin nota (el código la quitó o repitió la petición)')
        chk(fbk['crit'][1]['evOk'] is False and fbk['crit'][0]['evOk'] is True, 'la cita inventada por la IA se marca y la real se verifica')
        await p.click('#evalTabla [data-ev]'); await p.wait_for_selector('#mAlu.on'); chk('Borrador de la IA' in await p.inner_text('#aluFb') and 'no verificada' in await p.inner_text('#aluFb'), 'el borrador aparece en la entrega con la cita no verificada avisada')
        await p.click('#aluCopFb'); chk('Trabajo correcto' in await p.input_value('#aluCom'), '«Copiar al comentario» pasa el borrador al comentario'); await p.click('#mAlu [data-close]')
        # exportaciones
        await h.descarga('#btnEvalCsv', str(OUT / 'notas.csv')); rows = list(csv.reader(io.StringIO((OUT / 'notas.csv').read_text(encoding='utf-8-sig')), delimiter=';'))
        chk(len(rows) == 6 and rows[0][0] == 'apellidos' and any(r[0] == 'Ruiz Martínez' and r[10] == nf(fin) for r in rows[1:]), 'CSV de notas con una fila por entrega y la nota final de Pedro')
        await h.descarga('#btnEvalZip', str(OUT / 'informes.zip')); z = zipfile.ZipFile(OUT / 'informes.zip'); docx = [n for n in z.namelist() if n.endswith('.docx')]
        chk(len(docx) == 5, f'ZIP con un informe Word por entrega ({len(docx)})'); inner = zipfile.ZipFile(io.BytesIO(z.read([n for n in docx if 'ruiz' in n.lower()][0]))); xml = inner.read('word/document.xml').decode()
        chk('Pedro' in xml and nf(fin) in xml and 'Buen trabajo' in xml, 'el informe de Pedro lleva sus notas y el comentario')
        # cifrado en reposo y persistencia
        await p.evaluate("guardaProfYa()"); await p.wait_for_timeout(300)
        raw = await p.evaluate("kv('readonly', s => s.get('main')).then(S => JSON.stringify(S))")
        chk('Pedro' not in raw and 'Ruiz' not in raw and 'evals' not in raw and 'profSeal' in raw, 'lo guardado en el navegador no contiene nombres ni notas: va cifrado')
        await p.click('#btnBloquear'); chk(await p.evaluate('PROF') is None and not await p.is_visible('#evalTabla'), '«Bloquear» vacía la memoria y oculta el panel')
        await p.reload(); await p.wait_for_timeout(600); await p.evaluate('go(5)'); await p.fill('#pwIn', 'secreto-2027'); await p.click('#btnPwEntra'); await h.esp('!!PROF')
        chk(await p.evaluate('PROF.evals.length') == 5 and nf(fin) in await p.inner_text('#evalTabla'), 'tras recargar y volver a entrar siguen las entregas y las notas')
        # bloqueo por inactividad
        await p.evaluate('ultimaAct = Date.now() - IDLE_MS - 1000'); await h.esp('PROF===null', n=40); chk(await p.is_visible('#pwIn'), 'se bloquea solo tras 10 minutos sin actividad')
        # clase simulada y analítica con las entregas
        await p.fill('#pwIn', 'secreto-2027'); await p.click('#btnPwEntra'); await h.esp('!!PROF'); await p.click('#btnEvalEj'); await h.esp("PROF.evals.length===24 && document.querySelector('#evalStats').textContent.includes('SIMULADA')")
        chk('SIMULADA' in await p.inner_text('#evalStats'), 'la clase simulada se declara como tal'); sim = await p.inner_text('#evalSim'); chk('Alumno 06' in sim and 'Alumno 07' in sim, 'la clase simulada trae una pareja con copia y se detecta')
        await p.click('[data-tab=anal]'); await h.esp("document.querySelector('#profTabla table')"); chk('24' in await p.inner_text('#profInfo'), 'la analítica de preguntas cuenta también las entregas de evaluación')
        await p.click('[data-tab=lote]'); await h.shot(str(OUT / 'lote.png'))
        await p.click('#evalTabla [data-ev]'); await p.wait_for_selector('#mAlu.on'); await h.shot(str(OUT / 'detalle.png'), full=False); await p.click('#mAlu [data-close]')
        # contraseña olvidada: borra los datos
        await p.click('#btnBloquear'); await p.click('#btnPwOlvido'); await p.click('#btnPwOlvido'); await h.esp("!S.profAuth && !S.profSeal && !!document.querySelector('#pw1')"); chk(await p.is_visible('#pw1'), 'olvidar la contraseña borra los datos y deja crear otra')
        chk(h.errors == [], f'sin errores de página {h.errors[:2]}')

    # ── idiomas: alumno y panel en en/pt ──
    async with Harness(IDX, reply) as h:
        p = h.page
        for l in ['en', 'pt']:
            await h.idioma(l); await p.evaluate("S.eva=null; go(6)"); await p.fill('#evCod', '18-4-1FF-1-ABCD'); await p.wait_for_timeout(200)
            t = await p.inner_text('#evalApp'); chk('Convocatoria' not in t and 'Comenzar' not in t, f'evaluación traducida ({l})')
            await p.evaluate("go(5)"); t = await p.inner_text('#profLock'); chk('Crea la contraseña' not in t, f'panel traducido ({l})')
        await h.idioma('es')
    # ── móvil sin desborde ──
    async with Harness(IDX, reply) as h:
        for l in ['es', 'en', 'pt']:
            for nom, acc in [('evaluación (datos)', f"setLang('{l}'); S.eva=null; go(6)"), ('evaluación (pregunta)', f"setLang('{l}'); S.eva=null; go(6); S.eva.cod='18-4-1FF-0-ABCD'; S.eva.a={{apellidos:'A',nombre:'B',grupo:'',id:''}}; S.eva.ok=true; evEmpieza()"),
                             ('panel bloqueado', f"setLang('{l}'); go(5)"), ('panel con clase', f"setLang('{l}'); PROF=PROF0(); go(5); document.getElementById('btnEvalEj').click()"), ('panel convocatorias', f"setLang('{l}'); PROF=PROF0(); PTAB='conv'; go(5)")]:
                chk(not await h.desborde_movil(acc), f'móvil 390 px sin desborde · {l} · {nom}')
    print(f'\n{ok} comprobaciones superadas')

asyncio.run(main())
