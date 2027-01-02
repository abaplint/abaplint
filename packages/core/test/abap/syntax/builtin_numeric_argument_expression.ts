import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const declarations = `
DATA s TYPE string.
DATA c TYPE c LENGTH 10.
DATA x TYPE xstring.
DATA x4 TYPE x LENGTH 4.
DATA i TYPE i.
DATA d TYPE decfloat34.
DATA u TYPE utclong.
DATA itab TYPE STANDARD TABLE OF string WITH EMPTY KEY.
`;

const issuesOf = (code: string) => runProgram(declarations + code).map(issue => issue.getMessage());

const message = (kind: string, parameter: string, name: string) =>
  `A ${kind} expression cannot be passed to the numeric parameter "${parameter}" of "${name}"`;

describe("syntax.ts, string or bit expression as a numeric argument of a built-in function", () => {

  const operands: [string, string][] = [
    ["string", "c && c"],
    ["string", "`1` && `2`"],
    ["string", "'1' & '2' && c"],
    ["string", "|{ c }|"],
    ["string", "|1|"],
    ["string", "to_upper( c )"],
    ["string", "condense( c )"],
    ["string", "substring( val = `1` off = 1 )"],
    ["string", "concat_lines_of( itab )"],
    ["string", "cmax( val1 = c val2 = c )"],
    ["string", "boolc( i = 1 )"],
    ["string", "xsdbool( i = 1 )"],
    ["string", "( c && c )"],
    ["string", "( to_upper( c ) )"],
    ["bit", "x BIT-AND x"],
    ["bit", "BIT-NOT x"],
    ["bit", "bit-set( 1 )"],
    ["bit", "boolx( bool = i = 1 bit = 1 )"],
  ];
  for (const [kind, operand] of operands) {
    const code = `s = substring( val = \`abc\` off = ${operand} ).`;
    it(`error, ${code}`, () => {
      expect(issuesOf(code)).to.deep.equal([message(kind, "OFF", "substring")]);
    });
  }

  const calls: [string, string, string][] = [
    ["substring", "LEN", "s = substring( val = s len = OP )."],
    ["substring_after", "LEN", "s = substring_after( val = s sub = `a` len = OP )."],
    ["substring_before", "OCC", "s = substring_before( val = s sub = `a` occ = OP )."],
    ["substring_from", "OCC", "s = substring_from( val = s sub = `a` occ = OP )."],
    ["substring_to", "LEN", "s = substring_to( val = s sub = `a` len = OP )."],
    ["repeat", "OCC", "s = repeat( val = `a` occ = OP )."],
    ["segment", "INDEX", "s = segment( val = s index = OP sep = `a` )."],
    ["shift_left", "PLACES", "s = shift_left( val = s places = OP )."],
    ["shift_right", "CIRCULAR", "s = shift_right( val = s circular = OP )."],
    ["insert", "OFF", "s = insert( val = s sub = `a` off = OP )."],
    ["replace", "OCC", "s = replace( val = s sub = `a` occ = OP with = `a` )."],
    ["match", "OCC", "s = match( val = s pcre = `a` occ = OP )."],
    ["to_mixed", "MIN", "s = to_mixed( val = s min = OP )."],
    ["escape", "FORMAT", "s = escape( val = s format = OP )."],
    ["find", "OFF", "i = find( val = s sub = `a` off = OP )."],
    ["count", "LEN", "i = count( val = s sub = `a` len = OP )."],
    ["distance", "MAX", "i = distance( val1 = s val2 = s max = OP )."],
    ["char_off", "ADD", "i = char_off( val = s add = OP )."],
    ["contains", "OFF", "IF contains( val = s sub = `a` off = OP ).\nENDIF."],
    ["round", "DEC", "d = round( val = d dec = OP )."],
    ["rescale", "PREC", "d = rescale( val = d prec = OP )."],
    ["nmax", "VAL2", "d = nmax( val1 = 1 val2 = OP )."],
    ["ipow", "EXP", "d = ipow( base = 2 exp = OP )."],
    ["abs", "VAL", "d = abs( OP )."],
    ["sqrt", "VAL", "d = sqrt( OP )."],
    ["abs", "VAL", "IF abs( OP ) = 1.\nENDIF."],
    ["utclong_add", "DAYS", "u = utclong_add( val = u days = OP )."],
    ["utclong_add", "MINUTES", "u = utclong_add( val = u minutes = OP )."],
    ["utclong_add", "SECONDS", "u = utclong_add( val = u seconds = OP )."],
    ["bit-set", "VAL", "x = bit-set( OP )."],
    ["boolx", "BIT", "x = boolx( bool = i = 1 bit = OP )."],
  ];
  for (const [name, parameter, call] of calls) {
    for (const [kind, operand] of [["string", "c && c"], ["string", "to_upper( c )"], ["bit", "x4 BIT-AND x4"]]) {
      const code = call.replace("OP", operand);
      it(`error, ${code}`, () => {
        expect(issuesOf(code)).to.deep.equal([message(kind, parameter, name)]);
      });
    }
  }

  for (const code of [
    "s = substring( val = `abc` off = c ).",
    "s = substring( val = `abc` off = ( c ) ).",
    "s = substring( val = `abc` off = '1' & '2' ).",
    "s = substring( val = `abc` off = CONV string( c && c ) ).",
    "s = substring( val = `abc` off = CONV i( c && c ) ).",
    "s = substring( val = `abc` off = COND string( WHEN i = 1 THEN c && c ) ).",
    "s = substring( val = `abc` off = strlen( c && c ) + 1 ).",
    "s = substring( val = `abc` off = itab[ 1 ] ).",
    "s = substring( val = c && c off = 1 ).",
    "s = substring( val = to_upper( c ) off = find( val = c && c sub = |a| ) ).",
    "s = repeat( val = |a| occ = c ).",
    "d = abs( strlen( c && c ) ).",
    "d = nmax( val1 = CONV string( c ) val2 = strlen( to_upper( c ) ) ).",
    "d = round( val = d dec = s ).",
    "x = bit-set( strlen( c && c ) ).",
    "x = bit-set( c ).",
    "i = strlen( c && c ).",
  ]) {
    it(`ok, ${code}`, () => {
      expect(issuesOf(code)).to.deep.equal([]);
    });
  }

  it("ok, a method with the name of a built-in function", () => {
    const abap = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS to_upper IMPORTING val TYPE string RETURNING VALUE(result) TYPE i.
    CLASS-METHODS run IMPORTING s TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD to_upper.
  ENDMETHOD.
  METHOD run.
    DATA(sub) = substring( val = s off = to_upper( s ) ).
  ENDMETHOD.
ENDCLASS.`;
    expect(runProgram(abap).map(issue => issue.getMessage())).to.deep.equal([]);
  });

});
