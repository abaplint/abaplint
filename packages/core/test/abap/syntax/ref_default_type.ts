import {expect} from "chai";
import {Registry} from "../../../src";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ISpaghettiScopeNode} from "../../../src/abap/5_syntax/_spaghetti_scope";
import {ReferenceType} from "../../../src/abap/5_syntax/_reference";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";
import {runProgram} from "./_syntax_utils";

const HEAD = `
TYPES ty_it TYPE STANDARD TABLE OF i WITH EMPTY KEY.
TYPES: BEGIN OF ty_s,
         a TYPE i,
         b TYPE string,
         t TYPE ty_it,
         v TYPE voided,
       END OF ty_s.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS int_ref IMPORTING p TYPE REF TO i.
    CLASS-METHODS data_ref IMPORTING p TYPE REF TO data.
    CLASS-METHODS any IMPORTING p TYPE any.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD int_ref.
  ENDMETHOD.
  METHOD data_ref.
  ENDMETHOD.
  METHOD any.
  ENDMETHOD.
ENDCLASS.
DATA it TYPE ty_it.
DATA st TYPE STANDARD TABLE OF ty_s WITH EMPTY KEY.
DATA tt TYPE STANDARD TABLE OF ty_it WITH EMPTY KEY.
DATA ot TYPE STANDARD TABLE OF REF TO lcl WITH EMPTY KEY.
DATA dt TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
DATA rit TYPE STANDARD TABLE OF REF TO i WITH EMPTY KEY.
DATA vt TYPE STANDARD TABLE OF voided WITH EMPTY KEY.
DATA void TYPE voided.
DATA: BEGIN OF wa,
        r TYPE REF TO i,
        d TYPE REF TO data,
      END OF wa.
DATA row TYPE ty_s.
DATA int TYPE i.
DATA str TYPE string.
DATA ri TYPE REF TO i.
DATA rd TYPE REF TO data.
DATA rs TYPE REF TO ty_s.
DATA rt TYPE REF TO ty_it.
DATA o TYPE REF TO lcl.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <int> TYPE ty_it.
FIELD-SYMBOLS <tab> TYPE STANDARD TABLE.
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

function scopes(statement: string): ISpaghettiScopeNode[] {
  const {reg, obj} = parse(statement);
  const ret: ISpaghettiScopeNode[] = [];
  const collect = (node: ISpaghettiScopeNode) => {
    ret.push(node);
    node.getChildren().forEach(collect);
  };
  collect(new SyntaxLogic(reg, obj).run().spaghetti.getTop());
  return ret;
}

/** the types of the operators, in the order of the source */
function inferred(statement: string): string[] {
  const refs = scopes(statement).flatMap(s => s.getData().references)
    .filter(r => r.referenceType === ReferenceType.InferredType);
  refs.sort((a, b) => a.position.getStart().isAfter(b.position.getStart()) ? 1 : -1);
  return refs.map(r => (r.resolved as any).getType().toABAP());
}

describe("syntax, REF with a table expression and DEFAULT", () => {

  const valid = [
    "ri = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).",
    "ri = REF i( it[ 1 ] DEFAULT NEW #( 5 ) ).",
    "rd = REF i( it[ 1 ] DEFAULT NEW #( 5 ) ).",
    "<any> = REF i( it[ 1 ] DEFAULT NEW #( 5 ) ).",
    "ri ?= REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).",
    "ri = REF #( it[ 1 ] DEFAULT CAST #( rd ) ).",
    "DATA(z) = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).\nri = z.",
    "DATA(z) = REF i( it[ 1 ] DEFAULT NEW #( 5 ) ).\nri = z.",
    "DATA(z) = REF #( it[ 1 ] DEFAULT CAST #( rd ) ).\nri = z.",
    "DATA(z) = REF #( it[ 1 ] DEFAULT NEW #( LET x = 1 IN x ) ).",
    "DATA(z) = REF #( <int>[ 1 ] DEFAULT NEW #( 5 ) ).\nri = z.",
    // structures, tables and components
    "DATA(z) = REF #( st[ 1 ] DEFAULT NEW #( a = 1 b = 'c' ) ).\nz->a = 2.\nrs = z.",
    "DATA(z) = REF #( st[ 1 ] DEFAULT NEW #( ) ).\nrs = z.",
    "DATA(z) = REF #( tt[ 1 ] DEFAULT NEW #( ( 1 ) ( 2 ) ) ).\nrt = z.",
    "DATA(z) = REF #( st[ 1 ]-a DEFAULT NEW #( 5 ) ).\nri = z.",
    "DATA(z) = REF #( st[ 1 ]-t[ 1 ] DEFAULT NEW #( 5 ) ).\nri = z.",
    "DATA(z) = REF #( st[ 1 ]-t DEFAULT NEW #( ( 1 ) ) ).\nrt = z.",
    // a reference to a reference
    "DATA(z) = REF #( ot[ 1 ] DEFAULT NEW #( o ) ).\no = z->*.",
    "DATA(z) = REF #( ot[ 1 ] DEFAULT NEW #( ) ).",
    "DATA(z) = REF #( ot[ 1 ] DEFAULT NEW #( NEW #( ) ) ).",
    "DATA(z) = REF #( dt[ 1 ] DEFAULT NEW #( rd ) ).",
    // nested
    "DATA(z) = REF #( it[ 1 ] DEFAULT REF #( it[ 2 ] DEFAULT NEW #( 5 ) ) ).\nri = z.",
    "DATA(z) = REF #( it[ 1 ] DEFAULT COND #( WHEN int = 1 THEN NEW #( 5 ) ) ).",
    "DATA(z) = REF #( it[ 1 ] DEFAULT SWITCH #( int WHEN 1 THEN NEW #( 5 ) ELSE CAST #( rd ) ) ).",
    "DATA(z) = REF #( it[ 1 ] DEFAULT VALUE #( rit[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "DATA(z) = REF #( it[ 1 ] DEFAULT VALUE #( ) ).",
    // operand positions
    "lcl=>int_ref( REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "lcl=>data_ref( REF i( it[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "lcl=>any( REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "wa = VALUE #( r = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "ri = COND #( WHEN int = 1 THEN REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "ri = SWITCH #( int WHEN 1 THEN REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ).",
    "APPEND REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) TO rit.",
    "rit = VALUE #( ( REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ) ).",
    // the result is REF TO data
    "rd = REF #( it[ 1 ] DEFAULT CAST #( rd ) ).",
    "rd = REF data( it[ 1 ] DEFAULT CAST #( rd ) ).",
    "rd = REF #( it[ 1 ] DEFAULT REF #( str ) ).",
    "rd = REF data( it[ 1 ] DEFAULT REF #( str ) ).",
    "rd = REF #( it[ 1 ] DEFAULT VALUE #( ) ).",
    "rd = REF #( it[ 1 ] DEFAULT NEW string( ) ).",
    "rd = REF #( it[ 1 ] DEFAULT COND #( WHEN int = 1 THEN rd ELSE NEW string( ) ) ).",
    "rd = REF #( it[ 1 ] DEFAULT COND #( WHEN int = 1 THEN CAST #( ri ) ) ).",
    // the operand behind BASE gives the type
    "rd = REF #( it[ 1 ] DEFAULT NEW #( BASE row a = 1 ) ).",
    "rd = NEW #( BASE row a = 1 ).",
    // generic and unknown lines
    "ri = REF #( <tab>[ 1 ] DEFAULT NEW #( 5 ) ).",
    "DATA(z) = REF i( <tab>[ 1 ] DEFAULT NEW #( 5 ) ).\nri = z.",
    "rd = REF #( <tab>[ 1 ] DEFAULT CAST #( ri ) ).",
    "DATA(z) = REF #( vt[ 1 ] DEFAULT NEW #( a = 1 ) ).",
    "DATA(z) = REF #( vt[ 1 ] DEFAULT NEW #( ( 5 ) ) ).",
    "DATA(z) = REF #( st[ 1 ]-v DEFAULT CAST #( rd ) ).",
    "DATA(z) = REF voided( vt[ 1 ] DEFAULT NEW #( 5 ) ).",
    "void = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).",
    "rd = cl_voided=>m( NEW #( 5 ) ).",
    "rd = cl_voided=>m( p = NEW #( 5 ) ).",
    "rd = NEW cl_voided( NEW #( 5 ) )->m( ).",
    "rd = NEW ty_s( v = NEW #( 5 ) ).",
    "rd = NEW voided( NEW #( 5 ) ).",
    // no # behind DEFAULT, or no DEFAULT
    "DATA(z) = REF #( it[ 1 ] DEFAULT ri ).\nri = z.",
    "DATA(z) = REF #( it[ 1 ] DEFAULT NEW i( 5 ) ).",
    "DATA(z) = REF #( it[ 1 ] DEFAULT REF #( int ) ).",
    "DATA(z) = REF #( it[ 1 ] OPTIONAL ).\nri = z.",
    "DATA(z) = REF #( int ).\nri = z.",
  ];
  for (const statement of valid) {
    it("ok, " + statement.replace(/\n/g, " "), () => {
      expect(findings(statement).join()).to.equal("");
    });
  }

  const types: {[statement: string]: string[]} = {
    "DATA(z) = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).": ["REF TO i", "REF TO i"],
    "DATA(z) = REF #( it[ 1 ] DEFAULT CAST #( rd ) ).": ["REF TO i", "REF TO i"],
    "DATA(z) = REF #( st[ 1 ]-b DEFAULT NEW #( ) ).": ["REF TO string", "REF TO string"],
    "DATA(z) = REF #( ot[ 1 ] DEFAULT NEW #( o ) ).": ["REF TO REF TO lcl", "REF TO REF TO lcl"],
    // the type is given
    "rd = REF i( <tab>[ 1 ] DEFAULT NEW #( 5 ) ).": ["REF TO i", "REF TO i"],
    "rd = REF #( it[ 1 ] DEFAULT CAST #( ri ) ).": ["REF TO data", "REF TO data"],
  };
  for (const statement of Object.keys(types)) {
    it("the types of the operators, " + statement, () => {
      expect(inferred(statement)).to.deep.equal(types[statement]);
    });
  }

  const errors: {[statement: string]: string} = {
    // the result is REF TO data, which is no type for NEW
    "rd = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).": "no type for #",
    "rd = REF data( it[ 1 ] DEFAULT NEW #( 5 ) ).": "no type for #",
    "rd = REF #( it[ 1 ] DEFAULT REF #( it[ 2 ] DEFAULT NEW #( 5 ) ) ).": "no type for #",
    "rd = REF #( it[ 1 ] DEFAULT COND #( WHEN int = 1 THEN NEW #( 5 ) ) ).": "no type for #",
    "lcl=>data_ref( REF #( it[ 1 ] DEFAULT NEW #( 5 ) ) ).": "no type for #",
    "DATA(z) = REF #( <tab>[ 1 ] DEFAULT NEW #( 5 ) ).": "no type for #",
    "DATA(z) = REF #( dt[ 1 ] DEFAULT NEW #( NEW #( 5 ) ) ).": "no type for #",
    "rd = NEW #( 5 ).": "no type for #",
    "rd = NEW #( ).": "no type for #",
    "dt = VALUE #( ( NEW #( 5 ) ) ).": "no type for #",
    "wa = VALUE #( d = NEW #( 5 ) ).": "no type for #",
    "<any> = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).": "generic target",
    // no reference as the target
    "int = REF #( it[ 1 ] DEFAULT NEW #( 5 ) ).": "infer type",
    "o = REF #( it[ 1 ] DEFAULT NEW #( ) ).": "infer type",
    "DATA(z) = NEW #( 5 ).": "infer type",
    "DATA(z) = CAST #( rd ).": "infer type",
    // the content of NEW does not fit the line
    "DATA(z) = REF #( st[ 1 ] DEFAULT NEW #( a = nope ) ).": "\"nope\" not found",
    "DATA(z) = REF #( it[ 1 ] DEFAULT nope ).": "\"nope\" not found",
    "DATA(z) = REF #( it[ 1 ] DEFAULT REF #( str ) ).": "does not fit the type",
    "rd = REF any( it[ 1 ] DEFAULT NEW #( 5 ) ).": "generic type",
  };
  for (const statement of Object.keys(errors)) {
    it("error, " + statement, () => {
      const messages = findings(statement);
      expect(messages.join()).to.contain(errors[statement]);
      expect(messages.length).to.equal(1);
    });
  }

  it("the operand behind DEFAULT is read, also if the type is reported", () => {
    for (const type of ["#", "i", "any"]) {
      const names = scopes(`rd = REF ${type}( it[ 1 ] DEFAULT ri ).`).flatMap(s => s.getData().references)
        .filter(r => r.referenceType === ReferenceType.DataReadReference).map(r => r.resolved?.getName().toLowerCase());
      expect(names, type).to.include.members(["it", "ri"]);
    }
  });

});
