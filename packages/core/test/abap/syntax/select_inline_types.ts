import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ReleaseName} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {StructureType, TableType} from "../../../src/abap/types/basic";

function field(name: string, attributes: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME>${attributes}</DD03P>`;
}

const table = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0"><asx:values>
  <DD02V><TABNAME>ZORDERS</TABNAME><DDLANGUAGE>E</DDLANGUAGE>
   <TABCLASS>TRANSP</TABCLASS><DDTEXT>Orders</DDTEXT><CONTFLAG>A</CONTFLAG></DD02V>
  <DD03P_TABLE>
   ${field("ID", "<KEYFLAG>X</KEYFLAG><INTTYPE>C</INTTYPE><INTLEN>000020</INTLEN><NOTNULL>X</NOTNULL><DATATYPE>CHAR</DATATYPE><LENG>000010</LENG>")}
   ${field("QTY", "<INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE><LENG>000010</LENG>")}
   ${field("BIG", "<INTTYPE>8</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>INT8</DATATYPE><LENG>000019</LENG>")}
   ${field("AMOUNT", "<INTTYPE>P</INTTYPE><INTLEN>000006</INTLEN><DATATYPE>DEC</DATATYPE><LENG>000011</LENG><DECIMALS>000002</DECIMALS>")}
   ${field("RATIO", "<INTTYPE>F</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>FLTP</DATATYPE><LENG>000016</LENG>")}
   ${field("PRECISE", "<INTTYPE>e</INTTYPE><INTLEN>000016</INTLEN><DATATYPE>D34N</DATATYPE><LENG>000034</LENG>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

/** returns the type of the variable "v", after checking that the program has no syntax errors */
function findType(select: string, version: ReleaseName): AbstractType | undefined {
  const filename = "zfoobar.prog.abap";
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version}, rules: {parser_error: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, select));
  reg.addFile(new MemoryFile("zorders.tabl.xml", table)).parse();
  expect(reg.findIssues().map(i => i.getMessage())).to.deep.equal([]);
  const obj = reg.getObject("PROG", "ZFOOBAR") as ABAPObject;
  const scope = new SyntaxLogic(reg, obj).run().spaghetti.lookupPosition(new Position(1, 1), filename);
  return scope?.findVariable("v")?.getType();
}

function typeOf(select: string, version: ReleaseName = "Newest"): string | undefined {
  return findType(select, version)?.toABAP();
}

/** returns the names and types of the columns of the structure or internal table "v" */
function columnsOf(select: string): string[] | undefined {
  const type = findType(select, "Newest");
  const row = type instanceof TableType ? type.getRowType() : type;
  return row instanceof StructureType
    ? row.getComponents().map(c => `${c.name.toLowerCase()} TYPE ${c.type.toABAP()}`) : undefined;
}

describe("syntax, SELECT, types of inline declarations", () => {

  const elementary: {column: string, type: string}[] = [
    {column: "MAX( id )", type: "c LENGTH 10"},
    {column: "MAX( qty )", type: "i"},
    {column: "MIN( amount )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "SUM( qty )", type: "i"},
    {column: "SUM( DISTINCT amount )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "SUM( ratio )", type: "f"},
    {column: "SUM( qty ) AS total", type: "i"},
    {column: "MAX( o~qty )", type: "i"},
    {column: "MAX( upper( id ) )", type: "c LENGTH 10"},
    {column: "AVG( qty )", type: "f"},
    {column: "AVG( DISTINCT amount )", type: "f"},
    {column: "AVG( precise )", type: "decfloat34"},
    {column: "AVG( qty AS DEC( 16,4 ) )", type: "p LENGTH 9 DECIMALS 4"},
    {column: "AVG( big AS D16N )", type: "decfloat16"},
    {column: "AVG( qty AS D34N )", type: "decfloat34"},
    {column: "AVG( ratio AS FLTP )", type: "f"},
    {column: "COUNT( DISTINCT id )", type: "int8"},
    {column: "COUNT( * )", type: "int8"},
    {column: "o~id", type: "c LENGTH 10"},
    {column: "o~amount", type: "p LENGTH 6 DECIMALS 2"},
  ];

  for (const {column, type} of elementary) {
    it(`${column}, work area`, () => {
      expect(typeOf(`SELECT SINGLE FROM zorders AS o FIELDS ${column} WHERE id <> '' INTO @DATA(v).`)).to.equal(type);
    });

    it(`${column}, list of targets`, () => {
      expect(typeOf(`SELECT SINGLE FROM zorders AS o FIELDS ${column} WHERE id <> '' INTO (@DATA(v)).`)).to.equal(type);
    });
  }

  it("classic order of the clauses", () => {
    expect(typeOf(`SELECT SUM( qty ) FROM zorders INTO @DATA(v).`)).to.equal("i");
    expect(typeOf(`SELECT SUM( qty ) FROM zorders INTO @DATA(v).`, "v740sp05")).to.equal("i");
  });

  it("the columns of a structure", () => {
    const select = `SELECT SINGLE FROM zorders AS o FIELDS o~id, MAX( qty ) AS top, AVG( qty ) AS mean GROUP BY id INTO @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "top TYPE i", "mean TYPE f"]);
  });

  it("the columns of an internal table", () => {
    const select = `SELECT FROM zorders AS o FIELDS o~id, o~qty AS quantity INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "quantity TYPE i"]);
  });

  it("the columns of an internal table, one column", () => {
    expect(columnsOf(`SELECT FROM zorders AS o FIELDS o~qty INTO TABLE @DATA(v).`)).to.deep.equal(["qty TYPE i"]);
  });

  it("the columns of an internal table, aggregated", () => {
    const select = `SELECT FROM zorders AS o FIELDS o~id, SUM( o~amount ) AS total GROUP BY o~id INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "total TYPE p LENGTH 6 DECIMALS 2"]);
  });

  it("the columns of an internal table, aggregated from a join", () => {
    const select = `SELECT FROM zorders AS o INNER JOIN zorders AS p ON p~id = o~id
      FIELDS o~id, MAX( p~qty ) AS top GROUP BY o~id INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "top TYPE i"]);
  });

  it("a column of a calculation stays void", () => {
    expect(typeOf(`SELECT SINGLE FROM zorders FIELDS SUM( qty + 1 ) INTO @DATA(v).`)).to.contain("SELECT_todo11");
  });

  it("a number as a column does not void the type of the others", () => {
    const type = findType(`SELECT SINGLE FROM zorders FIELDS id, abs( qty - 1 ) AS a, SUM( qty ) AS s GROUP BY id, qty INTO @DATA(v).`, "Newest");
    expect(type).to.be.instanceof(StructureType);
    expect((type as StructureType).getComponentByName("s")?.toABAP()).to.equal("i");
  });

  it("a number as a column is counted, list of targets", () => {
    for (const list of ["5, id", "id, 5", "( 5 ), id", "id,( 5 )"]) {
      expect(typeOf(`SELECT SINGLE ${list} FROM zorders INTO (@DATA(v), @DATA(w)).`)).to.not.equal(undefined);
    }
  });

  it("an unknown column behind a number", () => {
    const reg = new Registry(new Config(JSON.stringify({...Config.getDefault().get(), rules: {check_syntax: true}})));
    reg.addFile(new MemoryFile("zfoobar.prog.abap", "DELETE FROM zorders WHERE 1 + qty > 5.\nDELETE FROM zorders WHERE 1 + nope > 5."));
    reg.addFile(new MemoryFile("zorders.tabl.xml", table)).parse();
    const issues = reg.findIssues().filter(i => i.getFilename() === "zfoobar.prog.abap");
    expect(issues.map(i => [i.getStart().getRow(), i.getMessage()])).to.deep.equal([[2, "checkFields, field NOPE not found"]]);
  });
});
