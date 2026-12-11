import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {IntegerType} from "../../../src/abap/types/basic";

const dtel = (name: string, dataType: string, length: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>${name}</ROLLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>data element</DDTEXT>
    <DATATYPE>${dataType}</DATATYPE>
    <LENG>${length}</LENG>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

const declarations = `
DATA b TYPE zint1.
DATA s TYPE zint2.
DATA i TYPE i.
DATA i8 TYPE int8.
DATA p TYPE p LENGTH 8 DECIMALS 2.
DATA f TYPE f.
DATA d16 TYPE decfloat16.
DATA d34 TYPE decfloat34.
DATA x TYPE x LENGTH 4.
DATA xs TYPE xstring.
DATA c TYPE c LENGTH 4.
`;

/** the type of the inline declaration "result", as toText gives it, b and s told apart from i */
function typeOf(code: string): string | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFiles([
    new MemoryFile(filename, declarations + code),
    new MemoryFile("zint1.dtel.xml", dtel("ZINT1", "INT1", "000003")),
    new MemoryFile("zint2.dtel.xml", dtel("ZINT2", "INT2", "000005")),
  ]).parse();
  const obj = reg.getFirstObject() as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  const type = scope?.findVariable("result")?.getType();
  if (type instanceof IntegerType) {
    return type.getBytes() === 1 ? "b" : type.getBytes() === 2 ? "s" : "i";
  }
  return type?.toABAP();
}

describe("syntax.ts, inline declaration from a calculation, the calculation type", () => {
  const types: {code: string, type: string}[] = [
    // b and s calculate in i
    {code: `b + b`, type: "i"},
    {code: `b / i`, type: "i"},
    {code: `i / b`, type: "i"},
    {code: `b + 1`, type: "i"},
    {code: `s + s`, type: "i"},
    {code: `s * b`, type: "i"},
    {code: `b + i8`, type: "int8"},
    {code: `b + p`, type: "p LENGTH 8 DECIMALS 0"},
    // x and xstring count as i, as d and t do
    {code: `x + x`, type: "i"},
    {code: `xs + xs`, type: "i"},
    {code: `x + xs`, type: "i"},
    {code: `x + i8`, type: "int8"},
    {code: `xs * f`, type: "f"},
    // ** is f, unless a decimal floating point operand is involved
    {code: `i ** i`, type: "f"},
    {code: `p ** i`, type: "f"},
    {code: `x ** i`, type: "f"},
    {code: `c ** i`, type: "f"},
    {code: `d16 ** i`, type: "decfloat16"},
    {code: `i ** d16`, type: "decfloat16"},
    {code: `d34 ** i`, type: "decfloat34"},
    {code: `d16 ** d34`, type: "decfloat34"},
    {code: `i + d16 ** 2`, type: "decfloat16"},
  ];

  for (const t of types) {
    it(`DATA(result) = ${t.code}.`, () => {
      expect(typeOf(`DATA(result) = ${t.code}.`)).to.equal(t.type);
    });
  }

  // a bit expression stays byte-like
  it("DATA(result) = x BIT-AND x.", () => {
    expect(typeOf(`DATA(result) = x BIT-AND x.`)).to.equal("x LENGTH 4");
  });

  it("DATA(result) = xs BIT-OR xs.", () => {
    expect(typeOf(`DATA(result) = xs BIT-OR xs.`)).to.equal("xstring");
  });
});
