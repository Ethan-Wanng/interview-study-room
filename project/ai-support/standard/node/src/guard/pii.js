function maskPii(text) {
  let hit = false;
  const masked = String(text).replace(/(1[3-9]\d)\d{4}(\d{4})/g, (_, a, b) => { hit = true; return `${a}****${b}`; });
  return { masked, hit };
}
module.exports = { maskPii };
