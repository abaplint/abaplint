import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(result: string): string[] {
  const abap = `
CLASS cx_root DEFINITION ABSTRACT.
  PUBLIC SECTION.
    METHODS constructor IMPORTING textid TYPE string OPTIONAL previous TYPE REF TO cx_root OPTIONAL.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
CLASS cx_static_check DEFINITION INHERITING FROM cx_root ABSTRACT.
ENDCLASS.
CLASS cx_static_check IMPLEMENTATION.
ENDCLASS.

INTERFACE lif.
ENDINTERFACE.

CLASS lcx DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    INTERFACES if_t100_dyn_msg.
    METHODS constructor IMPORTING value TYPE i OPTIONAL previous TYPE REF TO cx_root OPTIONAL PREFERRED PARAMETER value.
ENDCLASS.
CLASS lcx IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.

CLASS lcx_mandatory DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    INTERFACES if_t100_dyn_msg.
    METHODS constructor IMPORTING a TYPE i b TYPE i OPTIONAL.
ENDCLASS.
CLASS lcx_mandatory IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.

CLASS lcx_string DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING s TYPE string.
ENDCLASS.
CLASS lcx_string IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.

CLASS lcx_optional DEFINITION INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    METHODS constructor IMPORTING c TYPE i OPTIONAL d TYPE i OPTIONAL.
ENDCLASS.
CLASS lcx_optional IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
  ENDMETHOD.
ENDCLASS.

CLASS lcx_inherited DEFINITION INHERITING FROM lcx_optional.
ENDCLASS.
CLASS lcx_inherited IMPLEMENTATION.
ENDCLASS.

CLASS lcx_none DEFINITION INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_none IMPLEMENTATION.
ENDCLASS.

CLASS lcx_abstract DEFINITION ABSTRACT INHERITING FROM cx_static_check.
ENDCLASS.
CLASS lcx_abstract IMPLEMENTATION.
ENDCLASS.

CLASS lcx_protected DEFINITION INHERITING FROM cx_static_check CREATE PROTECTED.
ENDCLASS.
CLASS lcx_protected IMPLEMENTATION.
ENDCLASS.

CLASS lcx_private DEFINITION INHERITING FROM cx_static_check CREATE PRIVATE.
  PUBLIC SECTION.
    CLASS-METHODS run RAISING lcx_private.
ENDCLASS.
CLASS lcx_private IMPLEMENTATION.
  METHOD run.
    DATA(val) = COND i( WHEN 1 = 2 THEN 1 ELSE THROW lcx_private( ) ).
  ENDMETHOD.
ENDCLASS.

CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS f RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD f.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA n TYPE i.
  DATA r TYPE i.
  DATA t TYPE string.
  DATA o TYPE REF TO cx_root.
  r = ${result}.`;
  return runProgram(abap).map(i => i.getMessage());
}

const cond = (t: string) => `COND #( WHEN n = 0 THEN 1 ELSE THROW ${t} )`;
const swit = (t: string) => `SWITCH #( n WHEN 0 THEN 1 ELSE THROW ${t} )`;

describe("syntax, the class and the parameters behind THROW", () => {

  const notFound = `"nope" not found, findTop`;
  const unknownParameter = `Method importing parameter "NOPE" does not exist`;
  const twice = `Method parameter "VALUE" is supplied more than once`;
  const notCompatible = "Method parameter type not compatible";
  const notCompatibleValue = "Method parameter type not compatible, VALUE";
  const noDefault = "No default importing parameter";

  const errors: {abap: string, expected: string}[] = [
    // the class
    {abap: `zcx_nope( )`, expected: "THROW, unknown class zcx_nope"},
    {abap: `zcx_nope( MESSAGE e001(00) )`, expected: "THROW, unknown class zcx_nope"},
    {abap: `lif( )`, expected: "THROW, lif is not a class"},
    {abap: `lcx_abstract( )`, expected: "lcx_abstract is abstract, cannot be instantiated"},
    {abap: `cx_static_check( )`, expected: "cx_static_check is abstract, cannot be instantiated"},
    {abap: `lcx_private( )`, expected: "lcx_private cannot be instantiated, class is defined as private"},
    {abap: `lcx_protected( )`, expected: "lcx_protected cannot be instantiated, class is defined as protected"},
    // parameters with names
    {abap: `lcx( value = nope )`, expected: notFound},
    {abap: `lcx( nope = 1 )`, expected: unknownParameter},
    {abap: `lcx_none( nope = 1 )`, expected: unknownParameter},
    {abap: `lcx( value = 1 value = 2 )`, expected: twice},
    {abap: `lcx( value = o )`, expected: notCompatibleValue},
    {abap: `lcx( value = t )`, expected: notCompatibleValue},
    {abap: `lcx( value = lcl=>nope( ) )`, expected: `Method "nope" not found, methodCallChain`},
    {abap: `RESUMABLE lcx( value = nope )`, expected: notFound},
    {abap: `SHORTDUMP lcx( value = nope )`, expected: notFound},
    // a parameter without a name
    {abap: `lcx( nope )`, expected: notFound},
    {abap: `lcx( o )`, expected: notCompatible},
    {abap: `lcx_string( n )`, expected: notCompatible},
    {abap: `lcx_none( o )`, expected: noDefault},
    {abap: `lcx_optional( 1 )`, expected: noDefault},
    {abap: `lcx_inherited( 1 )`, expected: noDefault},
    // mandatory parameters
    {abap: `lcx_mandatory( )`, expected: `constructor parameter "a" must be supplied, lcx_mandatory`},
    {abap: `lcx_mandatory( b = 1 )`, expected: `method parameter "A" must be supplied`},
    {abap: `lcx_mandatory( MESSAGE e001(00) )`, expected: `constructor parameter "a" must be supplied, lcx_mandatory`},
    {abap: `lcx_mandatory( USING MESSAGE )`, expected: `constructor parameter "a" must be supplied, lcx_mandatory`},
    // the message, and parameters behind it
    {abap: `lcx( MESSAGE e001(00) WITH nope )`, expected: notFound},
    {abap: `lcx( MESSAGE ID nope NUMBER '001' )`, expected: notFound},
    {abap: `lcx( MESSAGE ID '00' NUMBER nope )`, expected: notFound},
    {abap: `lcx( MESSAGE ID '00' TYPE nope NUMBER '001' )`, expected: notFound},
    {abap: `lcx( MESSAGE e001(00) value = nope )`, expected: notFound},
    {abap: `lcx( MESSAGE e001(00) nope = 1 )`, expected: unknownParameter},
    {abap: `lcx( MESSAGE e001(00) WITH n nope = 1 )`, expected: unknownParameter},
    {abap: `lcx( MESSAGE ID '00' NUMBER '001' nope = 1 )`, expected: unknownParameter},
    {abap: `lcx( MESSAGE e001(00) value = 1 value = 2 )`, expected: twice},
    {abap: `lcx( MESSAGE e001(00) value = o )`, expected: notCompatibleValue},
    {abap: `lcx( USING MESSAGE nope = 1 )`, expected: unknownParameter},
    {abap: `lcx( USING MESSAGE value = nope )`, expected: notFound},
  ];

  for (const {abap, expected} of errors) {
    it(`error, THROW ${abap}`, () => {
      expect(run(cond(abap))[0]).to.equal(expected);
      expect(run(swit(abap))[0]).to.equal(expected);
    });
  }

  const ok: string[] = [
    `lcx( )`,
    `lcx( value = 1 )`,
    `lcx( n )`,
    `lcx( n + 1 )`,
    `lcx( previous = o value = n )`,
    `lcx( value = CONV #( '1' ) )`,
    `lcx( COND #( WHEN n = 1 THEN 2 ) )`,
    `lcx( value = lcl=>f( ) )`,
    `lcx_mandatory( 1 )`,
    `lcx_mandatory( a = 1 )`,
    `lcx_mandatory( a = 1 b = 2 )`,
    `lcx_mandatory( USING MESSAGE a = 1 )`,
    `lcx_none( )`,
    `lcx_none( previous = o )`,
    `lcx_optional( c = 1 )`,
    `lcx_inherited( c = 1 )`,
    `lcx_string( t )`,
    `lcx_string( |a| )`,
    `lcx_string( s = 'a' )`,
    `lcx( MESSAGE e001(00) )`,
    `lcx( MESSAGE e001(00) WITH n )`,
    `lcx( MESSAGE ID t NUMBER '001' )`,
    `lcx( MESSAGE e001(00) value = 1 )`,
    `lcx( MESSAGE ID '00' TYPE 'E' NUMBER '001' WITH n t value = 1 previous = o )`,
    `lcx( USING MESSAGE value = 1 )`,
    // not known here
    `cx_sy_zerodivide( )`,
    `cx_sy_zerodivide( previous = o )`,
    `cx_sy_void_class( n )`,
  ];

  for (const abap of ok) {
    it(`ok, THROW ${abap}`, () => {
      expect(run(cond(abap))).to.deep.equal([]);
      expect(run(swit(abap))).to.deep.equal([]);
    });
  }

  const let_: string[] = [
    `COND #( WHEN n = 0 THEN 1 ELSE LET z = 1 IN THROW lcx( z ) )`,
    `COND #( LET z = 1 IN WHEN n = 0 THEN 1 ELSE THROW lcx( value = z ) )`,
    `COND #( WHEN n = 0 THEN LET z = 1 IN THROW lcx( z ) ELSE 1 )`,
    `COND #( WHEN n = 0 THEN 1 ELSE LET z = 1 IN THROW lcx( MESSAGE e001(00) WITH z value = z ) )`,
    `SWITCH #( n WHEN 0 THEN 1 ELSE LET z = 1 IN THROW lcx( value = z ) )`,
    `SWITCH #( LET z = 1 IN n WHEN 0 THEN 1 ELSE THROW lcx( z ) )`,
  ];

  for (const abap of let_) {
    it(`ok, ${abap}`, () => {
      expect(run(abap)).to.deep.equal([]);
    });
  }

  it("the helper field of another result is not visible", () => {
    const abap = `COND #( WHEN n = 0 THEN LET z = 1 IN THROW lcx( z ) ELSE THROW lcx( z ) )`;
    expect(run(abap)[0]).to.equal(`"z" not found, findTop`);
  });

});
