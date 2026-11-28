# Cómo usamos el tablero Kanvas

El plan y el seguimiento del proyecto viven en **`kanvas.json`**, en la raíz del repo. Lo compartimos las personas y los agentes (Claude, Gemini…).

## Abrir el tablero

```bash
python .agents/skills/kanvas/kanvas.py serve
```

Se abre en el navegador (por defecto en `http://127.0.0.1:8765/`) y se actualiza solo, en menos de un segundo, cuando un agente cambia algo. Si Kanvas ya está abierto para otro proyecto, el comando añade este tablero y termina.

**No se edita `kanvas.json` a mano.** Las personas lo cambian desde el tablero y los agentes, con la CLI (`kanvas.py`), que aplica las reglas.

## Estados

```
proposed → todo → doing → review → done
```

| Estado | Quién lo pone | Significa |
|---|---|---|
| **proposed** | Un agente (o una persona) | Idea pendiente de aprobación |
| **todo** | La persona responsable, al aprobar | Aprobada. Aparece como **blocked** mientras tenga dependencias sin terminar |
| **doing** | Quien la empieza | En curso. El tablero muestra quién la empezó |
| **review** | El agente, al terminar, con un resumen | Pendiente de que una persona la revise |
| **done** | La persona, al aceptarla | Terminada |

Solo las personas aprueban propuestas, cambian tareas ya aprobadas y las dan por terminadas. Para devolver un trabajo, se manda de vuelta desde el tablero con un comentario. El agente lo verá como nota "Sent back:".

## Quién hace cada tarea

**Convención de este proyecto:** cada tarea lleva una **nota con el nombre del modelo** que debe hacerla (`Claude` o `Gemini`). Cada agente solo empieza las tareas que llevan su nombre. Las que no llevan nombre esperan a que la persona responsable las asigne.

Los agentes firman sus notas (`claude-code`, `gemini`…), así que en cada tarea se ve quién hizo qué.

## YOLO

Si se activa **YOLO** en una tarea, quedan aprobadas esa tarea y todas de las que depende. Los agentes las encadenan sin pedir revisión en cada una (pasan directamente a *done* con su resumen como nota), y **solo la tarea final** va a *review*. En este proyecto YOLO está activo en **HT-05** (runbook de la noche). Solo una persona puede activarlo o desactivarlo.

## Preguntas de los agentes

Cuando un agente necesita una respuesta para seguir, la tarea muestra **"waiting for the human"** con la pregunta, y la misma pregunta aparece en el chat del agente. Se responde en el chat; el agente apunta la respuesta como nota y continúa.

## Cómo escribir una tarea

- **Título:** qué se consigue, no cómo. Por ejemplo, "Proyecto Vercel con dos entornos automáticos".
- **Descripción:**
  1. qué logra y por qué importa, en una o dos líneas;
  2. lo que incluye, en lista si son varias cosas;
  3. **"Hecho cuando: …"**, una comprobación concreta que cualquiera pueda hacer.
- **Grupo:** el área de trabajo. Su prefijo forma el ID (`AR` Arquitectura, `IN` Infraestructura, `DG` Desarrollo general, `HT` How-tos). Las funciones (pactómetro, histórico, mapa, porra) tendrán sus propios grupos.
- **Dependencias:** si no se puede empezar hasta que otra esté terminada, enlázalas. El tablero la mostrará bloqueada hasta entonces.
- **Al terminar:** el resumen empieza por lo que ahora funciona, dice cómo se ha comprobado y qué debe revisar la persona.

## Comandos útiles para agentes

```bash
python .agents/skills/kanvas/kanvas.py status          # resumen del tablero
python .agents/skills/kanvas/kanvas.py ready           # tareas que se pueden empezar
python .agents/skills/kanvas/kanvas.py show AR-01      # detalle y notas
python .agents/skills/kanvas/kanvas.py --as claude-code start AR-01 -m "Plan: ..."
python .agents/skills/kanvas/kanvas.py --as claude-code finish AR-01 -m "Resumen..."
```

La guía completa para agentes está en [`.agents/skills/kanvas/SKILL.md`](../../.agents/skills/kanvas/SKILL.md).
