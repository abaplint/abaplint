import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Table} from "../../../src/objects";
import {StructureType} from "../../../src/abap/types/basic";
import {runMulti} from "./_syntax_utils";

type File = {filename: string, contents: string};

function xml(filename: string, values: string): File {
  return {filename, contents: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${values}
  </asx:values>
 </asx:abap>
</abapGit>`};
}

function tabl(name: string, fields: string[], category = "INTTAB"): File {
  return xml(name.toLowerCase() + ".tabl.xml", `<DD02V><TABNAME>${name}</TABNAME><TABCLASS>${category}</TABCLASS></DD02V>
<DD03P_TABLE>
${fields.map(f => `<DD03P>${f}</DD03P>`).join("\n")}
</DD03P_TABLE>`);
}

function char(name: string, key = ""): string {
  return `<FIELDNAME>${name}</FIELDNAME>${key}<DATATYPE>CHAR</DATATYPE><LENG>000001</LENG>`;
}

function include(fieldname: string, structure: string, group = ""): string {
  const groupname = group === "" ? "" : `<GROUPNAME>${group}</GROUPNAME>`;
  return `<FIELDNAME>${fieldname}</FIELDNAME><PRECFIELD>${structure}</PRECFIELD>${groupname}<COMPTYPE>S</COMPTYPE>`;
}

const LONG = "A23456789012345678901234567";

const files = [
  tabl("ZINNER", [char("A")]),
  // the group has a suffix, and the same without a suffix
  tabl("ZROW", [include(".INCLU-_S", "ZINNER", "G"), char("D")]),
  tabl("ZNOSUFFIX", [include(".INCLUDE", "ZINNER", "G"), char("D")]),
  // a structure with a group is included: with a suffix on both levels, on the outer one only, on the inner one only
  tabl("ZBOTH", [include(".INCLU-_X", "ZROW", "H"), char("E")]),
  tabl("ZOUTER", [include(".INCLU-_X", "ZNOSUFFIX", "H"), char("E")]),
  tabl("ZINSIDE", [include(".INCLUDE", "ZROW", "H"), char("E")]),
  tabl("ZNOGROUP", [include(".INCLU-_X", "ZROW"), char("E")]),
  tabl("ZTHREE", [include(".INCLU-_Y", "ZBOTH", "I")]),
  tabl("ZAPPEND", [char("E"), include(".INCLU--AP", "ZROW")]),
  tabl("ZTAB", [char("K", "<KEYFLAG>X</KEYFLAG>"), include(".INCLU-_S", "ZINNER", "G")], "TRANSP"),
  tabl("ZLONGIN", [char(LONG)]),
  tabl("ZLONG", [include(".INCLU-_XY", "ZLONGIN", "G")]),
  tabl("ZMISSING", [include(".INCLU-_S", "ZNOTFOUND", "G"), char("D")]),
  tabl("ZVOID", [include(".INCLU-_S", "VOIDED", "G"), char("D")]),
  xml("zsorted.ttyp.xml", `<DD40V><TYPENAME>ZSORTED</TYPENAME><ROWTYPE>ZROW</ROWTYPE><ROWKIND>S</ROWKIND>
<ACCESSMODE>S</ACCESSMODE><KEYDEF>K</KEYDEF><KEYKIND>U</KEYKIND></DD40V>
<DD42V><DD42V><TYPENAME>ZSORTED</TYPENAME><KEYFDPOS>0001</KEYFDPOS><ROWTYPEPOS>0001</ROWTYPEPOS><KEYFIELD>G</KEYFIELD></DD42V></DD42V>`),
];

/** the message of the first issue */
function first(abap: string): string | undefined {
  return runMulti([...files, {filename: "zfoobar.prog.abap", contents: abap}])[0]?.getMessage();
}

describe("syntax.ts, the group of a dictionary include has the suffix of the include", () => {
  function groups(name: string): string[] {
    const reg = new Registry().addFiles(files.map(f => new MemoryFile(f.filename, f.contents))).parse();
    const type = (reg.getObject("TABL", name) as Table).parseType(reg);
    expect(type).to.be.instanceof(StructureType);
    return (type as StructureType).getComponents().map(c =>
      c.name + (c.asInclude === true ? "*" : "") + (c.suffix === undefined ? "" : " " + c.suffix));
  }

  const structures: [string, string[]][] = [
    ["ZROW", ["G* _S", "A_S", "D"]],
    ["ZNOSUFFIX", ["G*", "A", "D"]],
    ["ZBOTH", ["H* _X", "G_X* _S_X", "A_S_X", "D_X", "E"]],
    ["ZOUTER", ["H* _X", "G_X* _X", "A_X", "D_X", "E"]],
    ["ZINSIDE", ["H*", "G* _S", "A_S", "D", "E"]],
    ["ZNOGROUP", ["G_X* _S_X", "A_S_X", "D_X", "E"]],
    ["ZTHREE", ["I* _Y", "H_Y* _X_Y", "G_X_Y* _S_X_Y", "A_S_X_Y", "D_X_Y", "E_Y"]],
    ["ZAPPEND", ["E", "G* _S", "A_S", "D"]],
    ["ZTAB", ["K", "G* _S", "A_S"]],
    ["ZLONG", ["G* _XY", LONG + "_XY"]],
  ];
  for (const [name, expected] of structures) {
    it(name, () => {
      expect(groups(name)).to.deep.equal(expected);
    });
  }

  // the row type, the key, and the components behind USING; r is a table with the same rows as l
  const using: [string, string, string][] = [
    ["zrow", "g", "a_s = a_s"],
    ["zrow", "g", "g = g"],
    ["zrow", "g", "g-a = a_s"],
    ["zrow", "a_s", "g = g"],
    ["zrow", "g d", "a_s = a_s d = d"],
    ["znosuffix", "g", "a = a"],
    ["zboth", "g_x", "a_s_x = a_s_x"],
    ["zboth", "g_x", "h-a_s = a_s_x"],
    ["zboth", "g_x", "h-g-a = a_s_x"],
    ["zboth", "h", "a_s_x = a_s_x d_x = d_x"],
    ["zboth", "h", "g_x = g_x d_x = d_x"],
    ["zouter", "g_x", "a_x = a_x"],
    ["zinside", "g", "a_s = a_s"],
    ["zinside", "h", "a_s = a_s d = d"],
    ["znogroup", "g_x", "a_s_x = a_s_x"],
    ["zthree", "g_x_y", "a_s_x_y = a_s_x_y"],
    ["zthree", "h_y", "a_s_x_y = a_s_x_y d_x_y = d_x_y"],
    ["zappend", "g", "a_s = a_s"],
    ["ztab", "g", "a_s = a_s"],
    ["zlong", "g", `${LONG}_xy = ${LONG}_xy`],
    ["zmissing", "g", "a_s = a_s"],
    ["zvoid", "g", "a_s = a_s"],
  ];
  for (const [row, key, components] of using) {
    for (const table of ["SORTED", "HASHED"]) {
      it(`${table}, ${row}, key ${key}, USING ${components}`, () => {
        const message = first(`
DATA r TYPE STANDARD TABLE OF ${row} WITH EMPTY KEY.
DATA l TYPE ${table} TABLE OF ${row} WITH UNIQUE KEY ${key}.
r = CORRESPONDING #( r FROM l USING ${components} ).`);
        expect(message).to.equal(undefined);
      });
    }
  }

  const data = `
DATA w TYPE zrow.
DATA b TYPE zboth.
DATA r TYPE STANDARD TABLE OF zrow WITH EMPTY KEY.
DATA rb TYPE STANDARD TABLE OF zboth WITH EMPTY KEY.
DATA l TYPE SORTED TABLE OF zrow WITH UNIQUE KEY g.
DATA lb TYPE HASHED TABLE OF zboth WITH UNIQUE KEY h.
DATA s TYPE STANDARD TABLE OF zboth WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS g_x e.
DATA d TYPE zsorted.
TYPES BEGIN OF ty.
INCLUDE TYPE zrow AS h RENAMING WITH SUFFIX _x.
TYPES END OF ty.
DATA t TYPE ty.
DATA lt TYPE HASHED TABLE OF ty WITH UNIQUE KEY g_x.
`;

  const valid = [
    `w-g-a = w-a_s.`,
    `b-h-g-a = b-g_x-a.`,
    `b-h-a_s = b-a_s_x.`,
    `t-h-g-a = t-g_x-a.`,
    `t-h-a_s = t-a_s_x.`,
    `r = CORRESPONDING #( r FROM lt USING a_s_x = a_s ).`,
    `r = CORRESPONDING #( r FROM d USING a_s = a_s ).`,
    `r = CORRESPONDING #( r FROM l USING a_s = d MAPPING d = d ).`,
    `rb = CORRESPONDING #( rb FROM s USING KEY k a_s_x = a_s_x e = e ).`,
    `READ TABLE l WITH TABLE KEY g = w-g INTO w.`,
    `w = l[ KEY primary_key a_s = 'A' ].`,
    `SORT rb BY g_x h e.`,
    `DELETE ADJACENT DUPLICATES FROM rb COMPARING g_x h.`,
    `DELETE s USING KEY k WHERE a_s_x = 'A'.`,
    `DELETE s USING KEY k WHERE g_x-a = 'A'.`,
    `LOOP AT s INTO b USING KEY k WHERE a_s_x = 'A'.\nENDLOOP.`,
    `w = CORRESPONDING #( b MAPPING g = g_x ).`,
    `w = CORRESPONDING #( b MAPPING a_s = a_s_x ).`,
  ];
  for (const code of valid) {
    it(code, () => {
      expect(first(data + code)).to.equal(undefined);
    });
  }

  const invalid: [string, string][] = [
    [`w-g-a_s = 'A'.`, "a_s"],
    [`b-h-g_x-a = 'A'.`, "g_x"],
    [`r = CORRESPONDING #( r FROM l USING d = d ).`, `"d" is not a component of the key "primary_key"`],
    [`rb = CORRESPONDING #( rb FROM lb USING a_s_x = a_s_x ).`, `the component "d_x" of the key "primary_key" is missing in USING`],
    [`rb = CORRESPONDING #( rb FROM lb USING d_x = d_x ).`, `the component "a_s_x" of the key "primary_key" is missing in USING`],
    [`rb = CORRESPONDING #( rb FROM lb USING g_x = g_x a_s_x = a_s_x d_x = d_x ).`, `the key component "a_s_x" is specified twice`],
    [`DELETE s USING KEY k WHERE e = 'A'.`, "WHERE cannot be optimized for secondary key K"],
  ];
  for (const [code, message] of invalid) {
    it("error, " + code, () => {
      expect(first(data + code)).to.contain(message);
    });
  }
});
