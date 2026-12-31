import {DDIC, ILookupResult} from "../ddic";

/** built-in types whose CDS name differs from the ABAP Dictionary name, or whose fixed length can be left out in CDS */
const BUILT_IN = new Map([
  ["D16N", {text: "DECFLOAT16", length: "16"}],
  ["D34N", {text: "DECFLOAT34", length: "34"}],
  ["FLTP", {text: "FLTP", length: "16"}],
]);

/** the type of a CDS type reference as written without spaces: a built-in type like "abap.char(10)",
 *  a CDS simple type or a data element */
export function resolveCDSType(ddic: DDIC, type: string, infoText: string): ILookupResult {
  const builtIn = type.match(/^abap\.(\w+)(?:\((\d+)(?:,(\d+))?\))?$/i);
  if (builtIn === null) {
    return ddic.lookupCDSType(type) ?? ddic.lookupDataElement(type);
  }
  const name = builtIn[1].toUpperCase();
  const known = BUILT_IN.get(name);
  return {type: ddic.textToType({text: known?.text ?? name, length: builtIn[2] ?? known?.length, decimals: builtIn[3], infoText})};
}
