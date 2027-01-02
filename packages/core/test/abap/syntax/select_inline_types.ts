import {expect} from "chai";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {Config} from "../../../src/config";
import {ReleaseName} from "../../../src/version";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {Position} from "../../../src/position";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {StructureType, TableType, VoidType} from "../../../src/abap/types/basic";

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
   ${field("TINY", "<INTTYPE>X</INTTYPE><INTLEN>000001</INTLEN><DATATYPE>INT1</DATATYPE><LENG>000003</LENG>")}
   ${field("SMALL", "<INTTYPE>X</INTTYPE><INTLEN>000002</INTLEN><DATATYPE>INT2</DATATYPE><LENG>000005</LENG>")}
   ${field("SHORT", "<INTTYPE>a</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>D16N</DATATYPE><LENG>000016</LENG>")}
   ${field("CODE", "<INTTYPE>N</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>NUMC</DATATYPE><LENG>000004</LENG>")}
   ${field("DAY", "<INTTYPE>D</INTTYPE><INTLEN>000016</INTLEN><DATATYPE>DATS</DATATYPE><LENG>000008</LENG>")}
   ${field("TEXT", "<INTTYPE>g</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>SSTR</DATATYPE><LENG>000256</LENG>")}
   ${field("PRECISE", "<INTTYPE>e</INTTYPE><INTLEN>000016</INTLEN><DATATYPE>D34N</DATATYPE><LENG>000034</LENG>")}
   ${field("HASH", "<INTTYPE>X</INTTYPE><INTLEN>000010</INTLEN><DATATYPE>RAW</DATATYPE><LENG>000010</LENG>")}
   ${field("NOTE", "<INTTYPE>g</INTTYPE><INTLEN>000008</INTLEN><DATATYPE>STRG</DATATYPE>")}
  </DD03P_TABLE>
 </asx:values></asx:abap></abapGit>`;

const filename = "zfoobar.prog.abap";

function buildRegistry(source: string, version: ReleaseName): Registry {
  const {syntax, ...json} = Config.getDefault().get();
  const config = {...json, syntax: {...syntax, version}, rules: {parser_error: true, check_syntax: true}};
  const reg = new Registry(new Config(JSON.stringify(config)));
  reg.addFile(new MemoryFile(filename, source));
  reg.addFile(new MemoryFile("zorders.tabl.xml", table)).parse();
  return reg;
}

function messages(source: string): string[] {
  return buildRegistry(source, "Newest").findIssues().map(i => i.getMessage());
}

/** returns the type of the variable "v", after checking that the program has no syntax errors */
function findType(select: string, version: ReleaseName): AbstractType | undefined {
  const reg = buildRegistry(select, version);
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

  // the type is undefined for a column that stays void
  const expressions: {column: string, type: string | undefined}[] = [
    // calculations
    {column: "qty + 1", type: "i"},
    {column: "qty * 2", type: "i"},
    {column: "- qty", type: "i"},
    {column: "( qty )", type: "i"},
    {column: "( qty + 1 ) * qty", type: "i"},
    {column: "tiny + tiny", type: "i"},
    {column: "qty + big", type: "int8"},
    {column: "ratio + 1", type: "f"},
    {column: "short + 1", type: "decfloat16"},
    {column: "short + ratio", type: "decfloat16"},
    {column: "precise * amount", type: "decfloat34"},
    {column: "- amount", type: "p LENGTH 6 DECIMALS 2"},
    {column: "amount + 1", type: undefined},
    {column: "SUM( qty ) + 1", type: "i"},
    {column: "SUM( qty + 1 )", type: "i"},
    {column: "COUNT( * ) + 1", type: "int8"},
    // literals
    {column: "'abc'", type: "c LENGTH 3"},
    {column: "'ab '", type: "c LENGTH 3"},
    {column: "'it''s'", type: "c LENGTH 4"},
    {column: "`abc`", type: "string"},
    {column: "5", type: "i"},
    {column: "-5", type: "i"},
    {column: "( 5 )", type: "i"},
    {column: "5000000000", type: "p LENGTH 8 DECIMALS 0"},
    {column: "CHAR`ab`", type: "c LENGTH 2"},
    {column: "INT8`5`", type: "int8"},
    {column: "RAW`AB12`", type: "x LENGTH 2"},
    {column: "DEC`5.25`", type: undefined},
    {column: "UNIT`K`", type: "c LENGTH 2"},
    {column: "UNIT`KG`", type: "c LENGTH 2"},
    {column: "UNIT`KGM`", type: "c LENGTH 3"},
    // host variables
    {column: "@sy-uname", type: "c LENGTH 12"},
    {column: "@( sy-uname )", type: "c LENGTH 12"},
    {column: "@sy-tabix + 1", type: "i"},
    {column: "@sy-datum", type: "d"},
    {column: "@sy-uname && 'x'", type: "c LENGTH 13"},
    // operator &&
    {column: "id && 'x'", type: "c LENGTH 11"},
    {column: "( 'x' && id ) && 'yz'", type: "c LENGTH 13"},
    // CASE
    {column: "CASE WHEN qty = 1 THEN 'a' ELSE 'bb' END", type: "c LENGTH 2"},
    {column: "CASE qty WHEN 1 THEN 'a' WHEN 2 THEN 'bbb' END", type: "c LENGTH 3"},
    {column: "CASE WHEN qty = 1 THEN id ELSE 'x' END", type: "c LENGTH 10"},
    {column: "CASE WHEN qty = 1 THEN @sy-uname ELSE 'x' END", type: "c LENGTH 12"},
    {column: "CASE WHEN qty = 1 THEN qty + 1 ELSE - 5 END", type: "i"},
    {column: "CASE WHEN 1 + qty > 2 THEN qty ELSE 5 END", type: "i"},
    {column: "CASE WHEN qty = 1 THEN qty ELSE big END", type: "int8"},
    {column: "CASE WHEN qty = 1 THEN NULL ELSE 1 END", type: "i"},
    {column: "CASE WHEN qty = 1 THEN code ELSE code END", type: "n LENGTH 4"},
    {column: "CASE WHEN qty = 1 THEN code ELSE '1' END", type: "c LENGTH 4"},
    {column: "CASE WHEN qty = 1 THEN day ELSE day END", type: "d"},
    {column: "CASE WHEN qty = 1 THEN id ELSE text END", type: "string"},
    {column: "CASE WHEN qty = 1 THEN amount ELSE amount END", type: "p LENGTH 6 DECIMALS 2"},
    {column: "CASE WHEN qty = 1 THEN amount ELSE 1 END", type: undefined},
    {column: "CASE WHEN qty = 1 THEN CASE WHEN qty = 2 THEN 'abcd' END ELSE 'b' END", type: "c LENGTH 4"},
    // functions
    {column: "abs( qty )", type: "i"},
    {column: "abs( amount )", type: "p LENGTH 6 DECIMALS 2"},
    {column: "div( big, 2 )", type: "int8"},
    {column: "mod( qty, 2 )", type: "i"},
    {column: "coalesce( qty, 0 )", type: "i"},
    {column: "coalesce( id, 'x' )", type: "c LENGTH 10"},
    {column: "coalesce( day, '20200101' )", type: "c LENGTH 8"},
    {column: "coalesce( amount, 0 )", type: undefined},
    {column: "length( id )", type: "i"},
    {column: "instr( id, 'x' )", type: "i"},
    {column: "concat( id, 'x' )", type: "c LENGTH 11"},
    {column: "concat( id, code )", type: "c LENGTH 14"},
    {column: "concat( id, text )", type: "string"},
    {column: "concat_with_space( id, 'x', 3 )", type: "c LENGTH 14"},
    {column: "left( id, 3 )", type: "c LENGTH 3"},
    {column: "lpad( id, 15, '0' )", type: "c LENGTH 15"},
    {column: "ltrim( code, '0' )", type: "c LENGTH 4"},
    {column: "upper( 'abc' )", type: "c LENGTH 3"},
    {column: "dats_add_days( day, 1 )", type: "d"},
    {column: "replace( id, 'x', 'yy' )", type: undefined},
    // CAST
    {column: "CAST( qty AS CHAR( 11 ) )", type: "c LENGTH 11"},
    {column: "CAST( qty + 1 AS CHAR( 11 ) )", type: "c LENGTH 11"},
    {column: "CAST( id AS CHAR )", type: "c LENGTH 10"},
    {column: "CAST( qty AS CHAR )", type: undefined},
    {column: "CAST( qty AS DEC( 13,2 ) )", type: "p LENGTH 7 DECIMALS 2"},
    {column: "CAST( qty AS DEC( 10 ) )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "CAST( id AS NUMC( 5 ) )", type: "n LENGTH 5"},
    {column: "CAST( id AS DATS )", type: "d"},
    {column: "CAST( qty AS FLTP )", type: "f"},
    {column: "CAST( qty AS INT8 )", type: "int8"},
    {column: "CAST( id AS TIMS )", type: "t"},
    {column: "CAST( id AS CLNT )", type: "c LENGTH 3"},
    {column: "CAST( id AS LANG )", type: "c LENGTH 1"},
    {column: "CAST( id AS CUKY )", type: "c LENGTH 5"},
    {column: "CAST( qty AS D16N )", type: "decfloat16"},
    {column: "CAST( qty AS D34N )", type: "decfloat34"},
    {column: "CAST( day AS DATN )", type: "d"},
    {column: "CAST( CAST( id AS TIMS ) AS TIMN )", type: "t"},
    {column: "CAST( utcl_current( ) AS UTCL )", type: "utclong"},
    {column: "CAST( qty AS SSTRING )", type: "string"},
    {column: "CAST( id AS SSTRING( 20 ) )", type: "string"},
    {column: "CAST( id AS SSTRING( @sy-abcde ) )", type: "string"},
    {column: "CAST( id AS UNIT( 2 ) )", type: "c LENGTH 2"},
    {column: "CAST( id AS UNIT( 3 ) )", type: "c LENGTH 3"},
    {column: "CAST( NULL AS UNIT( 3 ) )", type: "c LENGTH 3"},
    {column: "CAST( 'KG' AS UNIT )", type: "c LENGTH 2"},
    {column: "CAST( 'KGM' AS UNIT )", type: "c LENGTH 3"},
    {column: "CAST( CAST( id AS UNIT( 2 ) ) AS UNIT )", type: "c LENGTH 2"},
    {column: "CAST( hash AS RAW )", type: "x LENGTH 10"},
    {column: "CAST( note AS STRING )", type: "string"},
    // the length is not known here
    {column: "CAST( id AS UNIT )", type: undefined},
    {column: "CAST( id AS UNIT( 5 ) )", type: undefined},
    {column: "CAST( id AS CHAR( +2 ) )", type: undefined},
    {column: "CAST( id AS CHAR( @( 2 ) ) )", type: undefined},
    // the packed type of DIVISION
    {column: "division( qty, 2, 3 )", type: "p LENGTH 7 DECIMALS 3"},
    {column: "division( qty, 2, 0 )", type: "p LENGTH 6 DECIMALS 0"},
    {column: "division( qty, 2, 6 )", type: "p LENGTH 9 DECIMALS 6"},
    {column: "division( tiny, 2, 3 )", type: "p LENGTH 4 DECIMALS 3"},
    {column: "division( small, 2, 3 )", type: "p LENGTH 5 DECIMALS 3"},
    {column: "division( big, 2, 3 )", type: "p LENGTH 12 DECIMALS 3"},
    {column: "division( qty + 1, 2, 3 )", type: undefined},
    {column: "division( amount, 2, 3 )", type: undefined},
  ];

  for (const {column, type} of expressions) {
    it(`${column}, column of an internal table`, () => {
      const found = findType(`SELECT ${column} AS p FROM zorders INTO TABLE @DATA(v).`, "Newest");
      const component = ((found as TableType).getRowType() as StructureType).getComponentByName("p");
      if (type === undefined) {
        expect(component).to.be.instanceof(VoidType);
      } else {
        expect(component?.toABAP()).to.equal(type);
      }
    });
  }

  it("the other columns keep the type", () => {
    const type = findType(`SELECT id, amount + 1 AS p, qty + 1 AS q FROM zorders INTO TABLE @DATA(v).`, "Newest") as TableType;
    const row = type.getRowType() as StructureType;
    expect(row.getComponentByName("id")?.toABAP()).to.equal("c LENGTH 10");
    expect(row.getComponentByName("p")).to.be.instanceof(VoidType);
    expect(row.getComponentByName("q")?.toABAP()).to.equal("i");
  });

  it("an unknown component of the row is reported", () => {
    for (const column of ["qty + 1 AS p", "amount + 1 AS p", "'abc' AS p"]) {
      expect(messages(`SELECT id, ${column} FROM zorders INTO TABLE @DATA(tab).
LOOP AT tab INTO DATA(row).
  row-p = 2.
  row-nonexist = 2.
ENDLOOP.`)).to.deep.equal([`Component "nonexist" not found in structure`]);
    }
  });

  it("the columns of an internal table, expressions from a join", () => {
    const select = `SELECT o~id, p~qty + 1 AS q, o~id && p~id AS both FROM zorders AS o
      INNER JOIN zorders AS p ON p~id = o~id INTO TABLE @DATA(v).`;
    expect(columnsOf(select)).to.deep.equal(["id TYPE c LENGTH 10", "q TYPE i", "both TYPE c LENGTH 20"]);
  });

  it("a column in parentheses keeps its name", () => {
    expect(columnsOf(`SELECT id, ( qty ) FROM zorders INTO TABLE @DATA(v).`)).to.deep.equal(["id TYPE c LENGTH 10", "qty TYPE i"]);
    expect(columnsOf(`SELECT ( qty ) FROM zorders INTO TABLE @DATA(v).`)).to.deep.equal(["qty TYPE i"]);
  });

  it("no blank between the comma and the parenthesis, the alias name is used", () => {
    expect(columnsOf(`SELECT id,( qty ) AS a,( 5 ) AS b,( qty + 1 ) AS c, 'x' AS d FROM zorders INTO TABLE @DATA(v).`))
      .to.deep.equal(["id TYPE c LENGTH 10", "a TYPE i", "b TYPE i", "c TYPE i", "d TYPE c LENGTH 1"]);
  });

  it("a single expression without an alias name, the row is not a structure", () => {
    for (const [column, type] of [["qty + 1", "i"], ["5", "i"], ["'abc'", "c LENGTH 3"], ["@sy-uname", "c LENGTH 12"], ["MAX( qty )", "i"]]) {
      const found = findType(`SELECT ${column} FROM zorders INTO TABLE @DATA(v).`, "Newest") as TableType;
      expect(found.getRowType().toABAP()).to.equal(type);
    }
  });

  it("expressions, work area, list of targets and loop", () => {
    expect(typeOf(`SELECT SINGLE qty + 1 AS p FROM zorders INTO @DATA(v).`)).to.equal("i");
    expect(columnsOf(`SELECT SINGLE id, 'abc' AS p FROM zorders INTO @DATA(v).`)).to.deep.equal(["id TYPE c LENGTH 10", "p TYPE c LENGTH 3"]);
    expect(typeOf(`SELECT SINGLE id && 'x', 5 FROM zorders INTO (@DATA(v), @DATA(w)).`)).to.equal("c LENGTH 11");
    expect(columnsOf(`SELECT id, qty + 1 AS p FROM zorders INTO @DATA(v).\nENDSELECT.`)).to.deep.equal(["id TYPE c LENGTH 10", "p TYPE i"]);
  });

  it("UNION, the type of an expression depends on all the selects and stays void", () => {
    const type = findType(`SELECT 'a' AS p FROM zorders UNION SELECT id AS p FROM zorders INTO TABLE @DATA(v).`, "Newest") as TableType;
    expect((type.getRowType() as StructureType).getComponentByName("p")).to.be.instanceof(VoidType);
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
