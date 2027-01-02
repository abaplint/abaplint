import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const definitions = `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS str RETURNING VALUE(result) TYPE string.
    CLASS-METHODS chars IMPORTING p TYPE string.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD str.
  ENDMETHOD.
  METHOD chars.
  ENDMETHOD.
ENDCLASS.
TYPES ty_strings TYPE STANDARD TABLE OF string WITH EMPTY KEY.
DATA s TYPE string.
DATA i TYPE i.
DATA n TYPE c LENGTH 3.
DATA x TYPE x LENGTH 2.
DATA d TYPE decfloat34.
DATA t1 TYPE utclong.
DATA t2 TYPE utclong.
DATA tab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
START-OF-SELECTION.
`;

function run(statement: string): string[] {
  return runProgram(definitions + statement).map(i => i.getMessage());
}

function message(name: string): string {
  return `The result of "${name}" is character-like, the function cannot be used in a calculation`;
}

describe("syntax, functions with a character-like result as operands of a calculation", () => {
  const reported: [string, string][] = [
    ["i = boolc( s = `x` ) + i.", "boolc"],
    ["i = xsdbool( s = `x` ) * i - 1.", "xsdbool"],
    ["i = i - boolc( s = `x` ).", "boolc"],
    ["i = 2 * ( xsdbool( s = `x` ) ).", "xsdbool"],
    ["i = ( boolc( s = `x` ) ) + 1.", "boolc"],
    ["i = - boolc( s = `x` ).", "boolc"],
    ["i = + xsdbool( s = `x` ).", "xsdbool"],
    ["i = 1 + xsdbool( contains( val = s sub = `a` ) ).", "xsdbool"],
    ["IF 2 = 1 + xsdbool( s = `x` ). ENDIF.", "xsdbool"],
    ["i = condense( n ) + 1.", "condense"],
    ["i = 1 + condense( n ).", "condense"],
    ["i = - condense( n ).", "condense"],
    ["i = 1 - - condense( n ).", "condense"],
    ["i = - condense( n ) + 1.", "condense"],
    ["i = 1 + ( - condense( n ) ).", "condense"],
    ["i = 2 * ( condense( n ) ).", "condense"],
    ["i = 2 * ( ( condense( n ) ) ).", "condense"],
    ["i = ( condense( n ) ) * 2.", "condense"],
    ["i = 1 + to_upper( n ) * 2.", "to_upper"],
    ["i = repeat( val = `1` occ = 3 ) + 1.", "repeat"],
    ["i = condense( n ) DIV 2.", "condense"],
    ["i = 7 MOD condense( n ).", "condense"],
    ["d = condense( n ) ** 2.", "condense"],
    ["d = 2 ** condense( n ).", "condense"],
    ["d = condense( n ) / 2.", "condense"],
    ["i = 1 + cmax( val1 = n val2 = n ).", "cmax"],
    ["i = 1 + concat_lines_of( table = VALUE ty_strings( ) ).", "concat_lines_of"],
    ["i = 1 + substring( val = s off = 1 ).", "substring"],
    ["i += to_upper( n ) + 1.", "to_upper"],
    ["COMPUTE i = condense( n ) + 1.", "condense"],
    ["DATA(z) = condense( n ) + 1.", "condense"],
    ["s = |{ condense( n ) + 1 }|.", "condense"],
    ["IF condense( n ) + 1 = 2. ENDIF.", "condense"],
    ["i = tab[ condense( n ) + 1 ].", "condense"],
    ["i = REDUCE i( INIT q = 0 FOR k IN tab NEXT q = q + condense( n ) ).", "condense"],
  ];
  for (const [statement, name] of reported) {
    it(statement, () => {
      expect(run(statement)).to.deep.equal([message(name)]);
    });
  }

  for (const statement of ["i = abs( boolc( s = `x` ) ).", "i = abs( condense( n ) )."]) {
    it("argument of a numeric function, " + statement, () => {
      expect(run(statement).length).to.equal(1);
    });
  }

  it("both operands", () => {
    expect(run("i = condense( n ) + to_upper( n ).")).to.deep.equal([message("condense"), message("to_upper")]);
  });

  it("the operands that follow are checked", () => {
    for (const name of ["boolc( s = `x` )", "xsdbool( s = `x` )", "condense( n )"]) {
      const issues = run(`i = ${name} + unknown_name.`);
      expect(issues.length).to.equal(2);
      expect(issues[1]).to.contain("unknown_name");
    }
  });

  it("the condition behind a sign is checked", () => {
    const issues = run("i = - xsdbool( unknown_name = 1 ).");
    expect(issues.length).to.equal(2);
    expect(issues[0]).to.contain("unknown_name");
  });

  it("a string expression that starts with boolc( ) or xsdbool( ) is checked", () => {
    expect(run("s = xsdbool( i = 1 ) && unknown_name.").join()).to.contain("unknown_name");
    expect(run("s = boolc( i = 1 ) && REF #( i ).").length).to.equal(1);
  });

  const valid = [
    "i = condense( n ).",
    "s = boolc( i = 1 ).",
    "DATA(z) = xsdbool( i = 1 ).",
    "IF xsdbool( i = 1 ) = `X`. ENDIF.",
    "s = xsdbool( i = 1 ) && s.",
    "s = condense( n ) && boolc( i = 1 ) && s.",
    "lcl=>chars( xsdbool( i = 1 ) && n ).",
    "i = find( val = s sub = 'b' ) + 1.",
    "i = count( val = s sub = 'b' ) * 2 + strlen( s ).",
    "i = 7 DIV ( find_any_not_of( val = s sub = `a` ) + 1 ).",
    "i = find_end( val = s sub = `bc` ) ** 2 - distance( val1 = s val2 = `abc` ).",
    "d = utclong_diff( high = t2 low = t1 ) * 2.",
    "i = strlen( condense( n ) ) + 1.",
    "i = 1 + n.",
    "i = 1 + s.",
    "i = 1 + lcl=>str( ).",
    "i = - lcl=>str( ).",
    "i = lcl=>str( ) + 1.",
    "i = 1 + CONV string( condense( n ) ).",
    "i = 1 + EXACT i( condense( n ) ).",
    "i = 1 + COND i( WHEN xsdbool( s = `x` ) = `X` THEN 1 ).",
  ];
  for (const statement of valid) {
    it("valid, " + statement, () => {
      expect(run(statement)).to.deep.equal([]);
    });
  }

  it("valid, a method with the name of a built-in function", () => {
    const issues = runProgram(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS condense IMPORTING val TYPE string RETURNING VALUE(result) TYPE string.
    CLASS-METHODS run.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD condense.
  ENDMETHOD.
  METHOD run.
    DATA i TYPE i.
    i = 1 + condense( \`1\` ).
  ENDMETHOD.
ENDCLASS.`);
    expect(issues.length).to.equal(0);
  });
});
