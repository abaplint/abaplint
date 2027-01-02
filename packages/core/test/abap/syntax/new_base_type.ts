import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {IReference, ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./_syntax_utils";

const HEAD = `
TYPES: BEGIN OF ty_s,
         a TYPE i,
         b TYPE string,
       END OF ty_s.
TYPES: BEGIN OF ty_s2,
         a TYPE i,
         z TYPE i,
       END OF ty_s2.
TYPES: BEGIN OF ty_s3,
         x TYPE i,
         y TYPE i,
       END OF ty_s3.
TYPES ty_ints TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES ty_rows TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
TYPES ty_sorted TYPE SORTED TABLE OF ty_s WITH UNIQUE KEY a.
TYPES ty_hashed TYPE HASHED TABLE OF ty_s WITH UNIQUE KEY a.
TYPES ty_nokey TYPE STANDARD TABLE OF i.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS row RETURNING VALUE(r) TYPE ty_s.
    CLASS-METHODS any IMPORTING p TYPE any.
    CLASS-METHODS data IMPORTING p TYPE data.
    CLASS-METHODS row_ref IMPORTING p TYPE REF TO ty_s.
    CLASS-METHODS ret RETURNING VALUE(r) TYPE REF TO data.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD row.
  ENDMETHOD.
  METHOD any.
  ENDMETHOD.
  METHOD data.
  ENDMETHOD.
  METHOD row_ref.
  ENDMETHOD.
  METHOD ret.
    DATA local TYPE ty_s.
    r = NEW #( BASE local a = 1 ).
    RETURN NEW #( BASE local a = 1 ).
  ENDMETHOD.
ENDCLASS.
DATA row TYPE ty_s.
DATA row3 TYPE ty_s3.
DATA ints TYPE ty_ints.
DATA rows TYPE ty_rows.
DATA sorted TYPE ty_sorted.
DATA hashed TYPE ty_hashed.
DATA nokey TYPE ty_nokey.
DATA header TYPE STANDARD TABLE OF ty_s WITH HEADER LINE.
DATA inth TYPE STANDARD TABLE OF i WITH HEADER LINE.
DATA drefs TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA rrefs TYPE STANDARD TABLE OF REF TO ty_s WITH EMPTY KEY.
DATA: BEGIN OF wa,
        d TYPE REF TO data,
      END OF wa.
DATA void TYPE voided.
DATA int TYPE i.
DATA str TYPE string.
DATA dref TYPE REF TO data.
DATA rrow TYPE REF TO ty_s.
DATA rrow2 TYPE REF TO ty_s2.
DATA rints TYPE REF TO ty_ints.
DATA rrows TYPE REF TO ty_rows.
DATA rsorted TYPE REF TO ty_sorted.
DATA rhashed TYPE REF TO ty_hashed.
FIELD-SYMBOLS <row> TYPE ty_s.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <anytab> TYPE ANY TABLE.
FIELD-SYMBOLS <std> TYPE STANDARD TABLE.
START-OF-SELECTION.
`;

function parse(statement: string): {reg: Registry, obj: ABAPObject} {
  const reg = new Registry().addFile(new MemoryFile("zfoobar.prog.abap", HEAD + statement)).parse() as Registry;
  const obj = reg.getFirstObject() as ABAPObject;
  // a statement that does not parse has no findings
  const unknown = obj.getABAPFiles()[0].getStatements().filter(s => s.get() instanceof Unknown);
  expect(unknown.map(s => s.concatTokens()).join()).to.equal("");
  return {reg, obj};
}

function findings(statement: string): string[] {
  parse(statement);
  return runProgram(HEAD + statement, [], undefined, "^(?!(CL_)?VOIDED)").map(i => i.getMessage());
}

/** the references of the statement, which is behind the header */
function references(statement: string): IReference[] {
  const {reg, obj} = parse(statement);
  const ret: IReference[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    ret.push(...node.getData().references);
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, obj).run().spaghetti.getTop());
  return ret.filter(r => r.position.getStart().getRow() >= HEAD.split("\n").length);
}

describe("syntax, NEW #( BASE ... ), the operand behind BASE gives the type", () => {

  const valid = [
    "DATA(x) = NEW #( BASE row a = 1 ).\nrrow = x.\nx->a = 2.",
    "DATA(x) = NEW #( BASE ints ( 1 ) ).\nrints = x.",
    "DATA(x) = NEW #( BASE ints ( 1 ) ( 2 ) ( LINES OF ints ) ).\nrints = x.",
    "DATA(x) = NEW #( BASE rows ( a = 1 ) ).\nrrows = x.",
    "DATA(x) = NEW #( BASE rows a = 1 ( b = 'A' ) ).\nrrows = x.",
    "DATA(x) = NEW #( BASE ints FOR i = 1 UNTIL i > 3 ( i ) ).\nrints = x.",
    "DATA(x) = NEW #( BASE sorted ( a = 1 ) ).\nrsorted = x.",
    "DATA(x) = NEW #( BASE hashed ( a = 1 ) ).\nrhashed = x.",
    "DATA(x) = NEW #( BASE nokey ( 1 ) ).",
    "FINAL(x) = NEW #( BASE row a = 1 ).\nrrow = x.",
    // the operand is an expression with a type
    "DATA(x) = NEW #( BASE lcl=>row( ) a = 1 ).\nrrow = x.",
    "DATA(x) = NEW #( BASE rows[ 1 ] a = 1 ).\nrrow = x.",
    "DATA(x) = NEW #( BASE CONV ty_s( row ) a = 1 ).\nrrow = x.",
    "DATA(x) = NEW #( BASE VALUE ty_s( ) a = 1 ).\nrrow = x.",
    "DATA(x) = NEW #( BASE rrow->* a = 1 ).\nrrow = x.",
    "DATA(x) = NEW #( BASE <row> a = 1 ).\nrrow = x.",
    // a table with a header line
    "DATA(x) = NEW #( BASE header a = 1 ).\nrrow = x.",
    "DATA(x) = NEW #( BASE header[] ( a = 1 ) ).",
    // REF TO data
    "dref = NEW #( BASE row a = 1 ).",
    "dref = NEW #( BASE ints ( 1 ) ( 2 ) ).",
    "dref ?= NEW #( BASE row a = 1 ).",
    "wa = VALUE #( d = NEW #( BASE row a = 1 ) ).",
    "drefs = VALUE #( ( NEW #( BASE ints ( 1 ) ) ) ).",
    "dref = COND #( WHEN int = 1 THEN NEW #( BASE ints ( 1 ) ) ).",
    // the type of the target
    "rrow = NEW #( BASE row a = 1 ).",
    "rrow ?= NEW #( BASE row a = 1 ).",
    "rrow2 = NEW #( BASE row3 z = 1 ).",
    "rrow = NEW #( LET y = 1 IN BASE row a = y ).",
    "rrow = NEW #( BASE CORRESPONDING #( row ) a = 1 ).",
    "rrow = NEW #( BASE VALUE #( BASE row b = 'A' ) a = 1 ).",
    "lcl=>row_ref( NEW #( BASE row a = 1 ) ).",
    "APPEND NEW #( BASE row a = 1 ) TO rrefs.",
    "DATA(x) = VALUE #( BASE rrefs ( NEW #( BASE row a = 1 ) ) ).",
    // operand positions without a type
    "lcl=>any( NEW #( BASE row a = 1 ) ).",
    "lcl=>data( NEW #( BASE ints ( 1 ) ) ).",
    "CALL FUNCTION 'VOIDED' EXPORTING p = NEW #( BASE row a = 1 ).",
    "IF rrow = NEW #( BASE row a = 1 ).\nENDIF.",
    "IF NEW #( BASE row a = 1 ) IS BOUND.\nENDIF.",
    "DATA(x) = VALUE ty_s( LET y = NEW #( BASE row a = 1 ) IN a = y->a ).",
    "DATA(x) = COND #( WHEN int = 1 THEN rrow ELSE NEW #( BASE row a = 1 ) ).\nrrow = x.",
    // not known
    "DATA(x) = NEW #( BASE void a = 1 ).\nx->foo = 1.",
    "DATA(x) = NEW #( BASE void ( 1 ) ).",
    "dref = NEW #( BASE cl_voided=>m( ) ( a = 1 ) ).",
    "void = NEW #( BASE row a = 1 ).",
  ];
  for (const statement of valid) {
    it("ok, " + statement.replace(/\n/g, " "), () => {
      expect(findings(statement).join()).to.equal("");
    });
  }

  const noType = "NewObject, no type for #, BASE behind LET or with another #";
  const generic = "NewObject, no type for #, the operand behind BASE is generic";
  const noTable = "NewObject, the operand behind BASE is not an internal table";
  const noStructure = "NewObject, the operand behind BASE is not a structure";
  const target = "NewObject, no type for #, a target with a type is needed";
  const nope = "field nope does not exist in structure";
  const invalid: {[statement: string]: string} = {
    "DATA(x) = NEW #( BASE row nope = 1 ).": nope,
    "dref = NEW #( BASE row nope = 1 ).": nope,
    "lcl=>any( NEW #( BASE row nope = 1 ) ).": nope,
    "DATA(x) = NEW #( BASE rows ( nope = 1 ) ).": nope,
    "DATA(x) = NEW #( BASE row a = 1 ).\nx->nope = 1.": "Component \"nope\" not found in data reference structure",
    // no type behind BASE
    "DATA(x) = NEW #( LET y = 1 IN BASE row a = y ).": noType,
    "dref = NEW #( LET y = 1 IN BASE ints ( y ) ).": noType,
    "lcl=>any( NEW #( LET y = 1 IN BASE row a = y ) ).": noType,
    "DATA(x) = NEW #( BASE CORRESPONDING #( row ) a = 1 ).": noType,
    "dref = NEW #( BASE CORRESPONDING #( row ) a = 1 ).": noType,
    "lcl=>any( NEW #( BASE CORRESPONDING #( row ) a = 1 ) ).": noType,
    "DATA(x) = NEW #( BASE VALUE #( ) a = 1 ).": noType,
    "DATA(x) = NEW #( BASE VALUE #( BASE row a = 1 ) a = 1 ).": noType,
    "DATA(x) = NEW #( BASE VALUE #( rows[ 1 ] OPTIONAL ) a = 1 ).": noType,
    "DATA(x) = NEW #( BASE CONV #( row ) a = 1 ).": noType,
    "DATA(x) = NEW #( BASE EXACT #( row ) a = 1 ).": noType,
    "DATA(x) = NEW #( BASE COND #( WHEN int = 1 THEN row ) a = 1 ).": noType,
    "DATA(x) = NEW #( BASE FILTER #( sorted WHERE a = 1 ) ( a = 1 ) ).": noType,
    "DATA(x) = NEW #( BASE <any> a = 1 ).": generic,
    "DATA(x) = NEW #( BASE <any> ( 1 ) ).": generic,
    "dref = NEW #( BASE <any> a = 1 ).": generic,
    "lcl=>any( NEW #( BASE <any> a = 1 ) ).": generic,
    "DATA(x) = NEW #( BASE <anytab> ( 1 ) ).": generic,
    "dref = NEW #( BASE <std> ( 1 ) ).": generic,
    // the content does not fit
    "DATA(x) = NEW #( BASE int ( 1 ) ).": noTable,
    "dref = NEW #( BASE int ( 1 ) ).": noTable,
    "DATA(x) = NEW #( BASE row ( 1 ) ).": noTable,
    "DATA(x) = NEW #( BASE header ( a = 1 ) ).": noTable,
    "DATA(x) = NEW #( BASE inth ( 1 ) ).": noTable,
    "DATA(x) = NEW #( BASE str a = 1 ).": noStructure,
    "DATA(x) = NEW #( BASE rrow a = 1 ).": noStructure,
    "DATA(x) = NEW #( BASE sorted a = 1 ).": noStructure,
    "DATA(x) = NEW #( BASE nope a = 1 ).": "\"nope\" not found, findTop",
    "DATA(x) = NEW #( BASE ( row ) a = 1 ).": "Parentheses are only allowed around a calculation here",
    // the operand behind BASE is not enough
    "DATA(x) = COND #( WHEN int = 1 THEN NEW #( BASE row a = 1 ) ).": target,
    "DATA(x) = SWITCH #( int WHEN 1 THEN NEW #( BASE row a = 1 ) ).": target,
    "lcl=>any( COND #( WHEN int = 1 THEN NEW #( BASE row a = 1 ) ) ).": target,
    "DATA(x) = REF #( NEW #( BASE row a = 1 ) ).": target,
    "DATA(x) = EXACT #( NEW #( BASE row a = 1 ) ).": target,
    "NEW #( BASE row a = 1 ).": target,
    "NEW #( BASE row a = 1 )->a = 2.": "NewObject, no type for # in front of ->",
    "DATA(x) = NEW #( BASE row a = 1 )->a.": "NEW cannot be dereferenced directly",
    "DATA(x) = NEW #( BASE row a = 1 )->*.": "NEW cannot be dereferenced directly",
    // without BASE
    "DATA(x) = NEW #( 5 ).": "NewObject, todo, infer type",
    "DATA(x) = NEW #( a = 1 ).": "NewObject, todo, infer type",
    "dref = NEW #( 5 ).": "NewObject, REF TO data gives no type for #",
  };
  for (const statement of Object.keys(invalid)) {
    it("error, " + statement.replace(/\n/g, " "), () => {
      expect(findings(statement).join()).to.equal(invalid[statement]);
    });
  }

  // the type that the result refers to
  const types: {[statement: string]: string} = {
    "DATA(x) = NEW #( BASE row a = 1 ).": "ty_s",
    "dref = NEW #( BASE row a = 1 ).": "ty_s",
    "lcl=>any( NEW #( BASE row a = 1 ) ).": "ty_s",
    "DATA(x) = NEW #( BASE header a = 1 ).": "ty_s",
    "dref = NEW #( BASE ints ( 1 ) ).": "STANDARD TABLE OF i WITH DEFAULT KEY",
    "rrow2 = NEW #( BASE row3 z = 1 ).": "ty_s2",
  };
  for (const statement of Object.keys(types)) {
    it("type, " + statement, () => {
      const inferred = references(statement).filter(r => r.referenceType === ReferenceType.InferredType);
      expect(inferred.map(r => (r.resolved as any).getType().getType().toABAP()).join()).to.equal(types[statement]);
    });
  }

  it("the operand behind BASE is read once", () => {
    const reads = references("DATA(x) = NEW #( BASE row a = 1 ).")
      .filter(r => r.referenceType === ReferenceType.DataReadReference && r.resolved?.getName() === "row");
    expect(reads.length).to.equal(1);
  });

});
