(function (root) {
  "use strict";

  const elements = "H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U".split(" ");
  const token = name => String(name).replace(/(?:\s|_|\(|\[)*(?:wt\.?\s*%|%|ppm|ppb|ug\/g|µg\/g|mg\/kg|g\/t)[\s)\]]*$/i, "").replace(/[\s_()[\]{}.-]+/g, "").toLowerCase();
  const find = (name, choices) => choices.find(item => item.toLowerCase() === token(name)) || null;
  const element = name => find(name, elements);
  const unit = name => {
    const match = /(?:wt\.?\s*%|%|ppm|ppb|ug\/g|µg\/g|mg\/kg|g\/t)[\s)\]]*$/i.exec(name);
    return match?.[0].replace(/[\s)\]]/g, "").toLowerCase() || null;
  };
  const hasConcentrationUnit = name => /(?:ppm|ppb|ug\/g|µg\/g|mg\/kg|g\/t)[\s)\]]*$/i.test(name);

  root.ChemicalIdentity = Object.freeze({token, find, element, unit, hasConcentrationUnit});
})(typeof window === "undefined" ? globalThis : window);
