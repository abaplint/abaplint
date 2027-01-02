import {expect} from "chai";
import {IFile} from "../../../src/files/_ifile";
import {MemoryFile} from "../../../src/files/memory_file";
import {IRegistry} from "../../../src/_iregistry";
import {Registry} from "../../../src/registry";
import {DDIC} from "../../../src/ddic";
import {CharacterType, StructureType, TableType} from "../../../src/abap/types/basic";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {DataElement, Domain, Table, TableType as TableTypeObject} from "../../../src/objects";
import {runMulti} from "./_syntax_utils";

// a dictionary type of the data type UNIT has 2 or 3 characters, the types next to it have a fixed length

function xml(serializer: string, values: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${values}
  </asx:values>
 </asx:abap>
</abapGit>`;
}

function leng(length: number | undefined): string {
  return length === undefined ? "" : `<LENG>${length.toString().padStart(6, "0")}</LENG>`;
}

function dtel(length: number | undefined, datatype = "UNIT", name = "ZUNIT"): IFile {
  return new MemoryFile(name.toLowerCase() + ".dtel.xml", xml("LCL_OBJECT_DTEL", `   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DATATYPE>${datatype}</DATATYPE>
    ${leng(length)}
   </DD04V>`));
}

function dtelWithDomain(): IFile {
  return new MemoryFile("zunit.dtel.xml", xml("LCL_OBJECT_DTEL", `   <DD04V>
    <ROLLNAME>ZUNIT</ROLLNAME>
    <DOMNAME>ZDOMAIN</DOMNAME>
    <REFKIND>D</REFKIND>
   </DD04V>`));
}

function doma(length: number | undefined): IFile {
  return new MemoryFile("zdomain.doma.xml", xml("LCL_OBJECT_DOMA", `   <DD01V>
    <DOMNAME>ZDOMAIN</DOMNAME>
    <DATATYPE>UNIT</DATATYPE>
    ${leng(length)}
    <OUTPUTLEN>000003</OUTPUTLEN>
   </DD01V>`));
}

function ttyp(length: number | undefined): IFile {
  return new MemoryFile("zunits.ttyp.xml", xml("LCL_OBJECT_TTYP", `   <DD40V>
    <TYPENAME>ZUNITS</TYPENAME>
    <DATATYPE>UNIT</DATATYPE>
    ${leng(length)}
    <ACCESSMODE>T</ACCESSMODE>
    <KEYDEF>D</KEYDEF>
    <KEYKIND>N</KEYKIND>
   </DD40V>`));
}

// U2 and U3 have the type directly, E is typed with the data element
const tabl = new MemoryFile("ztab.tabl.xml", xml("LCL_OBJECT_TABL", `   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>U2</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000004</INTLEN>
     <DATATYPE>UNIT</DATATYPE>
     <LENG>000002</LENG>
     <MASK>  UNIT</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>U3</FIELDNAME>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000006</INTLEN>
     <DATATYPE>UNIT</DATATYPE>
     <LENG>000003</LENG>
     <MASK>  UNIT</MASK>
    </DD03P>
    <DD03P>
     <FIELDNAME>E</FIELDNAME>
     <ROLLNAME>ZUNIT</ROLLNAME>
     <ADMINFIELD>0</ADMINFIELD>
     <COMPTYPE>E</COMPTYPE>
    </DD03P>
   </DD03P_TABLE>`));

function registry(files: IFile[]): IRegistry {
  return new Registry().addFiles(files).parse();
}

function abap(type: AbstractType | undefined): string | undefined {
  expect(type).to.be.instanceof(CharacterType);
  return type?.toABAP();
}

describe("syntax.ts, the length of the dictionary type UNIT", () => {

  // an XML without the length gives the most common one
  const lengths: [number | undefined, string][] = [
    [2, "c LENGTH 2"],
    [3, "c LENGTH 3"],
    [undefined, "c LENGTH 3"],
  ];

  for (const [length, expected] of lengths) {
    it(`length ${length}, data element`, () => {
      const reg = registry([dtel(length)]);
      expect(abap((reg.getObject("DTEL", "ZUNIT") as DataElement).parseType(reg))).to.equal(expected);
    });

    it(`length ${length}, domain`, () => {
      const reg = registry([dtelWithDomain(), doma(length)]);
      expect(abap((reg.getObject("DOMA", "ZDOMAIN") as Domain).parseType(reg))).to.equal(expected);
      expect(abap((reg.getObject("DTEL", "ZUNIT") as DataElement).parseType(reg))).to.equal(expected);
    });

    it(`length ${length}, table type`, () => {
      const reg = registry([ttyp(length)]);
      const type = (reg.getObject("TTYP", "ZUNITS") as TableTypeObject).parseType(reg);
      expect(type).to.be.instanceof(TableType);
      expect(abap((type as TableType).getRowType())).to.equal(expected);
    });
  }

  it("fields of a table", () => {
    const reg = registry([tabl, dtel(2)]);
    const type = (reg.getObject("TABL", "ZTAB") as Table).parseType(reg);
    expect(type).to.be.instanceof(StructureType);
    const names = ["U2", "U3", "E"].map(n => abap((type as StructureType).getComponentByName(n)));
    expect(names).to.deep.equal(["c LENGTH 2", "c LENGTH 3", "c LENGTH 2"]);
  });

  it("the types next to it have a fixed length, also without a length in the XML", () => {
    const types: [string, number, string][] = [
      ["CUKY", 5, "c LENGTH 5"],
      ["CLNT", 3, "c LENGTH 3"],
      ["LANG", 1, "c LENGTH 1"],
      ["ACCP", 6, "n LENGTH 6"],
      ["DATS", 8, "d"],
      ["TIMS", 6, "t"],
    ];
    const ddic = new DDIC(new Registry());
    for (const [text, length, expected] of types) {
      for (const l of [length.toString().padStart(6, "0"), undefined]) {
        const type = ddic.textToType({text, length: l, decimals: undefined, infoText: "test"});
        expect(type.toABAP()).to.equal(expected, `${text} ${l}`);
      }
    }
  });

  function call(parameter: number, actual: string) {
    const files = [tabl, dtel(2), ttyp(2)].map(f => ({filename: f.getFilename(), contents: f.getRaw()}));
    return runMulti([...files, {filename: "zfoo.prog.abap", contents: `REPORT zfoo.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty TYPE c LENGTH ${parameter}.
    CLASS-METHODS m IMPORTING i TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA row TYPE ztab.
  DATA unit TYPE zunit.
  DATA units TYPE zunits.
  FIELD-SYMBOLS <unit> LIKE LINE OF units.
  lcl=>m( ${actual} ).`}]).map(i => i.getMessage());
  }

  for (const actual of ["row-u2", "row-e", "unit", "<unit>"]) {
    it(`${actual} has two characters`, () => {
      expect(call(2, actual)).to.deep.equal([]);
      expect(call(3, actual).join()).to.contain("not compatible");
    });
  }

  it("row-u3 has three characters", () => {
    expect(call(3, "row-u3")).to.deep.equal([]);
    expect(call(2, "row-u3").join()).to.contain("not compatible");
  });

});
