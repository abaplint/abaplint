import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {Unknown} from "../../src/abap/2_statements/statements/_statement";
import {getABAPObjects} from "../get_abap";

// full programs, statements must parse, and the structure and syntax checks must pass

function expectClean(abap: string) {
  const reg = new Registry().addFile(new MemoryFile("zparser_gaps.prog.abap", abap)).parse();
  for (const file of getABAPObjects(reg)[0].getABAPFiles()) {
    const unknown = file.getStatements().filter(s => s.get() instanceof Unknown).map(s => s.concatTokens());
    expect(unknown).to.deep.equal([]);
  }
  const issues = reg.findIssues()
    .filter(i => ["parser_error", "structure", "check_syntax"].includes(i.getKey()))
    .map(i => i.getKey() + ", row " + i.getStart().getRow() + ": " + i.getMessage());
  expect(issues).to.deep.equal([]);
}

describe("parser gaps, full programs", () => {

  describe("literal directly before ] or }", () => {
    const types = `
TYPES: BEGIN OF ty_row,
         kposn TYPE i,
         kschl TYPE c LENGTH 4,
         key   TYPE c LENGTH 1,
         field TYPE i,
       END OF ty_row.
DATA itab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA pos TYPE i.
DATA val TYPE string.
DATA num TYPE i.`;

    it("line_exists, literal before ]", () => {
      expectClean(`${types}
IF line_exists( itab[ kposn = pos kschl = 'MWR1'] ).
  WRITE 'found'.
ENDIF.`);
    });

    it("table expression, literal before ]", () => {
      expectClean(`${types}
val = itab[ key = 'A']-field.`);
    });

    it("literal before ] and } inside a macro", () => {
      expectClean(`${types}
DEFINE _read.
  val = itab[ key = 'A']-field.
  val = |{ num PAD = '0'}|.
END-OF-DEFINITION.
_read.`);
    });

    it("string template, literal before }", () => {
      expectClean(`${types}
val = |{ num WIDTH = 10 ALIGN = RIGHT PAD = '0'}|.`);
    });
  });

  it("macro name with dash", () => {
    expectClean(`
DEFINE ins-lg.
  WRITE &1.
  WRITE &2.
END-OF-DEFINITION.
ins-lg 'A' 'B'.`);
  });

  describe("chained macro call", () => {
    const macro = `
DEFINE cr.
  CLEAR &1.
  REFRESH &1.
END-OF-DEFINITION.
DATA: itab1 TYPE STANDARD TABLE OF i WITH DEFAULT KEY,
      itab2 TYPE STANDARD TABLE OF i WITH DEFAULT KEY,
      itab3 TYPE STANDARD TABLE OF i WITH DEFAULT KEY.`;

    it("expands and passes the syntax check", () => {
      expectClean(`${macro}
cr: itab1, itab2, itab3.`);
    });

    it("expanded statements are syntax checked", () => {
      const reg = new Registry().addFile(new MemoryFile("zparser_gaps.prog.abap", `${macro}
cr: itab1, itab2, nonexist.`)).parse();
      const issues = reg.findIssues().filter(i => i.getKey() === "check_syntax");
      expect(issues.length).to.be.greaterThan(0);
      expect(issues[0].getMessage()).to.contain("nonexist");
    });
  });

  describe("ABAP SQL expressions", () => {
    const decl = `
DATA lv_aufnr TYPE c LENGTH 12.
DATA lv_user TYPE c LENGTH 12.
DATA lv TYPE c LENGTH 12.`;

    it("host expression", () => {
      expectClean(`${decl}
SELECT SINGLE objnr FROM jest
  WHERE objnr = @( 'OR' && lv_aufnr ) AND stat = 'I0010'
  INTO @DATA(ls).
IF ls IS INITIAL.
  WRITE 'none'.
ENDIF.`);
    });

    it("CASE on the right side of a WHERE condition", () => {
      expectClean(`${decl}
SELECT value FROM tab
  WHERE param EQ ( CASE @lv_user WHEN 'A' THEN 'X' WHEN 'B' THEN 'Y'
                   ELSE @space END )
  ORDER BY werks
  INTO @lv.
ENDSELECT.
IF lv IS INITIAL.
  WRITE 'none'.
ENDIF.`);
    });

    it("parenthesized expression right after a comma in the field list", () => {
      expectClean(`${decl}
SELECT a~f1,a~f2,( a~f3 && b~f4 ) AS k
  INTO TABLE @DATA(lt)
  FROM a INNER JOIN b ON a~id = b~id
  WHERE a~f1 = 'B'.
IF lines( lt ) > 0.
  WRITE 'found'.
ENDIF.`);
    });

    it("nested join without parentheses", () => {
      expectClean(`${decl}
SELECT a~f1, c~f2 FROM a
  INNER JOIN b ON b~id = a~id
  INNER JOIN c JOIN d ON c~k = d~k ON c~k = a~k
  WHERE a~f1 = @lv INTO TABLE @DATA(lt).
IF lines( lt ) > 0.
  WRITE 'found'.
ENDIF.`);
    });
  });

  it("field group with dash", () => {
    expectClean(`
DATA op TYPE i.
FIELD-GROUPS: header, op-raster.
INSERT op INTO op-raster.
EXTRACT op-raster.
LOOP.
  AT op-raster.
    WRITE 'x'.
  ENDAT.
ENDLOOP.`);
  });

  describe("lower priority", () => {
    const decl = `
TYPES: BEGIN OF ty_line,
         id   TYPE i,
         pos  TYPE c LENGTH 1,
         qty  TYPE i,
         ind  TYPE c LENGTH 1,
         flag TYPE c LENGTH 1,
       END OF ty_line.
TYPES ty_tab TYPE STANDARD TABLE OF ty_line WITH DEFAULT KEY.
DATA lt TYPE ty_tab.
DATA lt_tmp TYPE ty_tab.
DATA lt_src TYPE ty_tab.
DATA wa TYPE ty_line.
DATA idx TYPE i.
DATA lv_key TYPE string.`;

    it("CORRESPONDING mapping DEFAULT", () => {
      expectClean(`${decl}
lt = CORRESPONDING #( BASE ( lt ) lt_tmp MAPPING ind = DEFAULT 'C' ).`);
    });

    it("FOR GROUPS with WHERE and LET", () => {
      expectClean(`${decl}
DATA(lt_sum) = VALUE ty_tab(
  FOR GROUPS <key> OF <g> IN lt_src WHERE ( pos = 'C' )
      GROUP BY ( id = <g>-id )
  LET line = REDUCE #( INIT l TYPE ty_line FOR <m> IN GROUP <key>
                       NEXT l-id = <m>-id l-qty = l-qty + <m>-qty )
  IN ( line ) ).`);
    });

    it("MODIFY USING KEY dynamic", () => {
      expectClean(`${decl}
MODIFY lt FROM wa INDEX idx USING KEY (lv_key) TRANSPORTING flag.`);
    });

    it("MESSAGE, literal concatenation with text symbol", () => {
      expectClean(`
MESSAGE 'first part of a long text ' & 'second part'(w01) TYPE 'W'.
CONSTANTS lc_text TYPE string VALUE 'first ' & 'second'(w01).`);
    });

    it("FOR SCALAR FUNCTION", () => {
      expectClean(`
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES if_amdp_marker_hdb.
    CLASS-METHODS calc FOR SCALAR FUNCTION some_ddl_function.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD calc BY DATABASE FUNCTION FOR HDB LANGUAGE SQLSCRIPT OPTIONS READ-ONLY.
    result = 1;
  ENDMETHOD.
ENDCLASS.`);
    });
  });

});
