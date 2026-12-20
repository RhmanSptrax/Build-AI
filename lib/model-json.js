// Repair only unambiguous JSON shorthand, never evaluate provider text.
// Skip quoted strings (including escapes) so labels remain unchanged.
export function modelJson(text) {
  try {
    return JSON.parse(text)
  } catch (error) {
    const fixed = text.replace(
      /"(?:[^"\\]|\\.)*"|([,:\[]\s*)(-?)\.(?=\d)|,(?=\s*[}\]])/g,
      (match, prefix, sign) => {
        if (match.startsWith('"')) return match
        return prefix ? prefix + sign + '0.' : ''
      },
    )
    if (fixed === text) throw error
    return JSON.parse(fixed)
  }
}
