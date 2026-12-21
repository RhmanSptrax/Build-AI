// Repair only unambiguous JSON shorthand, never evaluate provider text.
// Skip quoted strings (including escapes) so labels remain unchanged.
// Parametric programs add one more shorthand the model slips into:
// bare expressions without quotes, e.g. [1,"Lis",-(W/2+0.01),floorY,0,...].
// Quote those; the recipe interpreter evaluates them safely later.
const BARE_EXPR =
  /"(?:[^"\\]|\\.)*"|([,:\[]\s*)(-?)\.(?=\d)|,(?=\s*[}\]])|([,:\[]\s*)(-?\((?:[^()]|\([^()]*\))*\)(?:\s*[-+*/%]\s*-?(?:\d+(?:\.\d+)?|[A-Za-z_]\w*))*|-?[A-Za-z_]\w*(?:\s*[-+*/%]\s*\(?-?(?:\d+(?:\.\d+)?|[A-Za-z_]\w*)\)?)+|-?(?:true|false|null)\b|-?[A-Za-z_]\w*)(?=\s*[,}\]])/g

export function modelJson(text) {
  try {
    return JSON.parse(text)
  } catch (error) {
    const fixed = text.replace(BARE_EXPR, (match, prefix, sign, exprPrefix, expr) => {
      if (match.startsWith('"')) return match
      if (expr !== undefined) {
        if (/^-?(true|false|null)$/.test(expr)) return match
        return exprPrefix + JSON.stringify(expr.replace(/\s+/g, ''))
      }
      return prefix ? prefix + sign + '0.' : ''
    })
    // Stray quote after a number: 0.05", -> 0.05,
    const cleaned = fixed.replace(/"(?:[^"\\]|\\.)*"|(\d)"(?=\s*[,}\]])/g,
      (match, digit) => (digit ? digit : match))
    if (cleaned === text) throw error
    return JSON.parse(cleaned)
  }
}
