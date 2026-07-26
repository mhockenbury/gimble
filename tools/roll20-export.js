/*
 * gimble — Roll20 character exporter (paste into the browser console)
 *
 * HOW TO USE
 *  1. Log in to Roll20 and open the VTT for your campaign (app.roll20.net/editor),
 *     OR open a single character sheet.
 *  2. Open the browser devtools console (F12 → Console).
 *  3. Paste this whole file and press Enter.
 *  4. It prints JSON for every character it can see AND copies it to your clipboard.
 *  5. Paste that JSON back to gimble.
 *
 * This uses YOUR already-authenticated browser session. It shares no tokens.
 * It only READS character attributes; it changes nothing.
 *
 * Roll20 stores sheet data as "attribs" — {name, current, max} rows. This dumps
 * them raw so the gimble parser can map them (attrib names are sheet-specific).
 */
(function () {
  function attribsToObject(attribs) {
    // attribs may be a Backbone collection (.toJSON) or a plain array.
    const rows = typeof attribs?.toJSON === 'function' ? attribs.toJSON() : attribs || []
    const out = {}
    for (const a of rows) {
      const name = a.name ?? a.get?.('name')
      if (!name) continue
      out[name] = {
        current: a.current ?? a.get?.('current') ?? '',
        max: a.max ?? a.get?.('max') ?? '',
      }
    }
    return out
  }

  function collectFromCampaign() {
    // Classic VTT: window.Campaign().characters is a Backbone collection.
    const chars = window.Campaign?.().characters
    if (!chars) return null
    const list = typeof chars.toJSON === 'function' ? chars.models : chars
    return list.map((c) => {
      const get = (k) => c.get?.(k) ?? c.attributes?.[k]
      return {
        id: get('id'),
        name: get('name'),
        attribs: attribsToObject(get('attribs') ?? c.attribs),
      }
    })
  }

  function collectFromSingleSheet() {
    // Fallback: a single open sheet exposes its character on various globals.
    const c = window.character || window.currentCharacter
    if (!c) return null
    const get = (k) => c.get?.(k) ?? c.attributes?.[k]
    return [{ id: get('id'), name: get('name'), attribs: attribsToObject(get('attribs') ?? c.attribs) }]
  }

  const characters = collectFromCampaign() || collectFromSingleSheet()

  if (!characters || characters.length === 0) {
    console.warn(
      '[gimble] No characters found on window.Campaign() or as a single sheet.\n' +
        'Make sure you are in the VTT editor or on a character sheet, then re-run.\n' +
        'If this persists, tell gimble what page you are on and paste any error above.',
    )
    return
  }

  const payload = { source: 'roll20', exportedCharacters: characters.length, characters }
  const json = JSON.stringify(payload, null, 2)
  console.log(json)
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(json).then(
      () => console.log(`[gimble] Copied ${characters.length} character(s) to clipboard.`),
      () => console.log('[gimble] Could not copy automatically — select the JSON above and copy it.'),
    )
  }
})()
