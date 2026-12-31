import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";

// a dictionary floating point type is calculated with like the built-in type it stands for, FLTP like f,
// and a decimal floating point type of length 34 like decfloat34

function dtel(name: string, datatype: string, length: number) {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DATATYPE>${datatype}</DATATYPE>
    <LENG>${String(length).padStart(6, "0")}</LENG>
    <DECIMALS>000016</DECIMALS>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

function typeOf(abap: string, name: string): {type: string | undefined, issues: string[]} {
  const filename = "zfoo.prog.abap";
  const reg = new Registry()
    .addFile(new MemoryFile("zfltp.dtel.xml", dtel("ZFLTP", "FLTP", 16)))
    .addFile(new MemoryFile("zdf34.dtel.xml", dtel("ZDF34", "DF34_RAW", 34)))
    .addFile(new MemoryFile(filename, abap))
    .parse();
  const obj = reg.getObject("PROG", "ZFOO") as ABAPObject;
  const result = new SyntaxLogic(reg, obj).run();
  const scope = result.spaghetti.lookupPosition(new Position(1, 1), filename);
  return {type: scope?.findVariable(name)?.getType().toABAP(), issues: result.issues.map(i => i.getMessage())};
}

describe("syntax.ts, calculation type with a dictionary floating point type", () => {
  const tests: {code: string, type: string}[] = [
    {code: `fl * 2`, type: "f"},
    {code: `2 * fl`, type: "f"},
    {code: `fl + i`, type: "f"},
    {code: `fl * p`, type: "f"},
    {code: `fl * d16`, type: "decfloat16"},
    {code: `df * 2`, type: "decfloat34"},
    {code: `df * f`, type: "decfloat34"},
    {code: `nmax( val1 = fl val2 = i )`, type: "f"},
  ];

  for (const t of tests) {
    it(`DATA(x) = ${t.code} is ${t.type}`, () => {
      const result = typeOf(`DATA fl TYPE zfltp.
DATA df TYPE zdf34.
DATA i TYPE i.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA(x) = ${t.code}.`, "x");
      expect(result.issues).to.deep.equal([]);
      expect(result.type).to.equal(t.type);
    });
  }
});
