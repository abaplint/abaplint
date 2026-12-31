import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {BlockIndentation, BlockIndentationConf} from "../../src/rules";
import {Issue} from "../../src/issue";
import {testRule, testRuleFix, testRuleFixAll} from "./_utils";

function findIssues(abap: string, conf = new BlockIndentationConf()): readonly Issue[] {
  const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
  const rule = new BlockIndentation();
  rule.setConfig(conf);
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

const good = [
  "parser error.",
  "foo( a = 1 b  = 2 ).",
  "foo(\n).",
  "foo(\n  a = 1\n).",
  "  foo(\n    a = 1\n  ).",
  "foo(\n  l_name\n).",
  "me->read(\n  EXPORTING\n    i_name = l_name\n  IMPORTING\n    e_text = DATA(l_text)\n    e_error = DATA(l_error)\n).",
  "me->read(\n  EXPORTING\n    a = 1\n  CHANGING\n    b = c\n  RECEIVING\n    d = e\n  EXCEPTIONS\n    failed = 1\n    OTHERS = 2\n).",
  "l_text = me->reader(\n  i_name = l_name\n)->text(\n  i_from = 1\n  i_to = 2\n).",
  "DATA(l_items) = VALUE t_items(\n  ( id = 1 price = 2 )\n  (\n    id = 2\n    price = 3\n  )\n).",
  "l_text = COND string(\n  WHEN l_count = 0 THEN `none`\n  WHEN l_count = 1 THEN `one`\n  ELSE `many`\n).",
  "l_text = SWITCH string(\n  l_count\n  WHEN 0 THEN `none`\n  ELSE `many`\n).",
  "l_total = REDUCE i(\n  INIT l_sum = 0\n  FOR l_item IN l_items\n  WHERE ( price > 1 )\n  NEXT l_sum = l_sum + l_item-price\n).",
  "l_item = NEW #(\n  id = 1\n  price = 2\n).",
  // the other lines of an argument are not checked
  "foo(\n  a = 1 +\n        2\n  b = 3\n).",
  "IF foo(\n  a = 1\n) = 2\n    AND b = 3.\nENDIF.",
  "foo(\n  \" comment\n  a = 1 \" comment\n\n  b = 2 ##NEEDED\n) ##NO_TEXT.",
  // not in a bracket of a call or constructor expression
  "CALL FUNCTION 'FOO'\n  EXPORTING\n    a   = 1\n    bcd = 2.",
  "l_bool = xsdbool( a = 1\n              AND b = 2 ).",
  "DEFINE _foo.\n  foo( a = &1\n       b = 2 ).\nEND-OF-DEFINITION.\n_foo 2.",
];

const bad: {abap: string, row: number, col: number, message: string}[] = [
  {abap: "foo( a = 1\n  b = 2\n).", row: 1, col: 6, message: `Start a new line at "a"`},
  {abap: "foo(\n  a = 1 b = 2\n).", row: 2, col: 9, message: `Start a new line at "b"`},
  {abap: "foo(\n    a = 1\n).", row: 2, col: 5, message: `Indent "a" to column 3`},
  {abap: "foo(\n  a = 1 ).", row: 2, col: 9, message: `Start a new line at ")"`},
  {abap: "foo(\n  a = 1\n  ).", row: 3, col: 3, message: `Indent ")" to column 1`},
  {abap: "foo(\n  a = 1\n)\n.", row: 4, col: 1, message: `Move "." behind the closing bracket`},
  {abap: "foo(\n  a   = 1\n).", row: 2, col: 7, message: `Use one blank in front of "="`},
  {abap: "foo(\n  a =\n    1\n).", row: 3, col: 5, message: `Use one blank in front of "1"`},
  {abap: "foo(\n  EXPORTING a = 1\n).", row: 2, col: 13, message: `Start a new line at "a"`},
];

const fixes = [
  {
    input: `me->read( EXPORTING i_name  = l_name
          IMPORTING e_text  = DATA(l_text)
                    e_error = DATA(l_error) ).`,
    output: `me->read(
  EXPORTING
    i_name = l_name
  IMPORTING
    e_text = DATA(l_text)
    e_error = DATA(l_error)
).`,
  },
  {
    input: `  l_text = me->reader( i_name = l_name
    )->text( i_from = 1
             i_to   = 2 ).`,
    output: `  l_text = me->reader(
    i_name = l_name
  )->text(
    i_from = 1
    i_to = 2
  ).`,
  },
  {
    input: `DATA(l_items) = VALUE t_items( LET k = 1 IN BASE old FOR a IN b WHERE ( x = 1 ) LET q = a IN
     ( id = 1 price  = 2 ) ( id = 2
     price = 3 ) ( LINES OF foo ) ).`,
    output: `DATA(l_items) = VALUE t_items(
  LET k = 1 IN
  BASE old
  FOR a IN b
  WHERE ( x = 1 )
  LET q = a IN
  ( id = 1 price  = 2 )
  (
    id = 2
    price = 3
  )
  ( LINES OF foo )
).`,
  },
  {
    input: `l_text = COND string( WHEN l_count = 0
                        OR l_count = 9 THEN \`none\`
                      WHEN l_count = 1 THEN \`one\` ELSE \`many\` ).`,
    output: `l_text = COND string(
  WHEN l_count = 0
    OR l_count = 9 THEN \`none\`
  WHEN l_count = 1 THEN \`one\`
  ELSE \`many\`
).`,
  },
  {
    input: `l_text = SWITCH string( LET z = 1 IN l_count WHEN 0 THEN \`none\`
  ELSE \`many\` ).`,
    output: `l_text = SWITCH string(
  LET z = 1 IN
  l_count
  WHEN 0 THEN \`none\`
  ELSE \`many\`
).`,
  },
  {
    input: `l_total = REDUCE i( INIT l_sum   = 0 FOR l_item IN l_items WHERE ( price > 1 )
  NEXT l_sum  += l_item-price ).`,
    output: `l_total = REDUCE i(
  INIT l_sum = 0
  FOR l_item IN l_items
  WHERE ( price > 1 )
  NEXT l_sum += l_item-price
).`,
  },
  { // brackets in arguments, and the other lines of an argument move with it
    input: `bar( VALUE #( a   = 1
              bcd = c + d *
                    f( x = 1
                       y = 2 ) - 3 ) ).`,
    output: `bar(
  VALUE #(
    a = 1
    bcd = c + d *
          f(
            x = 1
            y = 2
          ) - 3
  )
).`,
  },
  {
    input: `y = CORRESPONDING ty( foo
  MAPPING a = b
          c = d ).`,
    output: `y = CORRESPONDING ty(
  foo
    MAPPING a = b
            c = d
).`,
  },
  {
    input: `y = CONV i( LET a = 1 IN
  a ) + 2.`,
    output: `y = CONV i(
  LET a = 1 IN
  a
) + 2.`,
  },
  {
    input: `foo( a = 1 " first
" second

* third
     b = 2 ##NEEDED
     c = 3 ) ##NO_TEXT.`,
    output: `foo(
  a = 1 " first
  " second

* third
  b = 2 ##NEEDED
  c = 3
) ##NO_TEXT.`,
  },
  { // the first part of a chained statement stays as it is
    input: `WRITE: / foo( a = 1 ), bar( a = 1
  b = 2 ).`,
    output: `WRITE: / foo( a = 1 ), bar(
  a = 1
  b = 2
).`,
  },
  {
    input: "foo( a = 1\r\n     b = 2 ).\r\nbar( ).",
    output: "foo(\r\n  a = 1\r\n  b = 2\r\n).\r\nbar( ).",
  },
];

/** fullFormat */
const full: BlockIndentationConf = {...new BlockIndentationConf(), fullFormat: true};

const goodFull = [
  "foo(\n  a = 1 +\n        2\n  b = 3\n).",
  "IF foo(\n  a = 1\n) = 2\n  AND b = 3.\nENDIF.",
  "IF foo(\n  a = 1\n) = 2 AND b = 3.\nENDIF.",
  "foo(\n  \" comment\n  a = 1 \" comment\n\n  b = 2 ##NEEDED\n) ##NO_TEXT.",
  "CALL FUNCTION 'FOO' EXPORTING a = 1 bcd = 2.",
  "CALL FUNCTION 'FOO'\n  EXPORTING\n    a = 1\n    bcd = 2.",
  "l_bool = xsdbool(\n  a = 1\n  AND b = 2\n).",
  "IF a = 1 AND ( b = 2 OR c = 3 ).\nENDIF.",
  "IF a BETWEEN 1\n    AND 2.\nENDIF.",
  // blanks in literals, and in front of comments and pragmas
  "a = |x   { b }   y| && `   ` && 'a   b'.   \" comment",
  "DATA a TYPE i   ##NEEDED.",
  "foo( a ) \" comment\n.",
  "a = b+1(2).",
  "EXEC SQL.\n  SELECT   a   FROM b\nENDEXEC.",
  "parser   error   .",
  "DATA: a TYPE i, b TYPE i.",
  "DATA:\n  a TYPE i, \" comment\n\n  \" comment\n  b TYPE i.",
  "METHODS foo IMPORTING a TYPE i RETURNING VALUE(r) TYPE i RAISING cx_root.",
  "METHODS foo\n  REDEFINITION.",
  "DEFINE _foo.\n  foo( a = &1\n       b = 2 ).\nEND-OF-DEFINITION.\n_foo 2.",
];

const badFull: {abap: string, row: number, col: number, message: string}[] = [
  {abap: "foo(\n  a = 1\n)\n.", row: 4, col: 1, message: `Use no blanks in front of "."`},
  {abap: "foo(\n  a   = 1\n).", row: 2, col: 7, message: `Use one blank in front of "="`},
  {abap: "foo(\n  a =\n    1\n).", row: 3, col: 5, message: `Use one blank in front of "1"`},
  {abap: "foo(\n  EXPORTING a = 1\n).", row: 2, col: 13, message: `Start a new line at "a"`},
  {abap: "a   = 1.", row: 1, col: 5, message: `Use one blank in front of "="`},
  {abap: "a = 1 .", row: 1, col: 7, message: `Use no blanks in front of "."`},
  {abap: "a =\t1.", row: 1, col: 5, message: `Use one blank in front of "1"`},
  {abap: "WHILE a = 1\n    AND b = 2.\nENDWHILE.", row: 2, col: 5, message: `Indent "AND" to column 3`},
];

const fixesFull = [
  { // the operator moves to the start of the line, and all of them start a line
    input: `  IF a   = 1 AND
     b = 2 AND NOT ( c = 3
     OR d = 4 ) OR foo( x = 1
      y = 2 ) = 3.
  ENDIF.`,
    output: `  IF a = 1
    AND b = 2
    AND NOT (
      c = 3
      OR d = 4
    )
    OR foo(
      x = 1
      y = 2
    ) = 3.
  ENDIF.`,
  },
  {
    input: `LOOP AT tab INTO row WHERE a = 1
                       AND ( b = 2 OR
                             c = 3 ).
ENDLOOP.`,
    output: `LOOP AT tab INTO row WHERE a = 1
  AND (
    b = 2
    OR c = 3
  ).
ENDLOOP.`,
  },
  {
    input: `SELECT SINGLE a FROM tab INTO b
  WHERE a = 1
    AND ( b = 2
     OR c = 3 ).`,
    output: `SELECT SINGLE a FROM tab INTO b
  WHERE a = 1
    AND (
      b = 2
      OR c = 3
    ).`,
  },
  { // a comment stays where it is
    input: `IF a = 1 AND " first
     b = 2
* second
     AND c = 3.
ENDIF.`,
    output: `IF a = 1
  AND " first
     b = 2
* second
  AND c = 3.
ENDIF.`,
  },
  {
    input: `l_bool = xsdbool( a = 1
              AND b = 2 ).`,
    output: `l_bool = xsdbool(
  a = 1
  AND b = 2
).`,
  },
  {
    input: `  CALL FUNCTION 'FOO' DESTINATION dest EXPORTING a   = 1
      bcd = foo( x = 1
                 y = 2 ) TABLES t = tab
    EXCEPTIONS system_failure = 1 MESSAGE text OTHERS = 2
    .`,
    output: `  CALL FUNCTION 'FOO' DESTINATION dest
    EXPORTING
      a = 1
      bcd = foo(
        x = 1
        y = 2
      )
    TABLES
      t = tab
    EXCEPTIONS
      system_failure = 1 MESSAGE text
      OTHERS = 2.`,
  },
  {
    input: "foo( a = 1\r\n     b = 2 ).\r\nbar( ).",
    output: "foo(\r\n  a = 1\r\n  b = 2\r\n).\r\nbar( ).",
  },
];

const fixesChains = [
  {
    input: "DATA :   a   TYPE   i  ,b TYPE i.",
    output: "DATA: a TYPE i, b TYPE i.",
  },
  {
    input: `  DATA: a      TYPE i,
        bcd    TYPE string, " comment
          " other
        e TYPE i ##NEEDED, f TYPE i
        .`,
    output: `  DATA:
    a TYPE i,
    bcd TYPE string, " comment
    " other
    e TYPE i ##NEEDED,
    f TYPE i.`,
  },
  {
    input: `TYPES: BEGIN OF ty,
  a TYPE i,
  BEGIN OF sub,
  b TYPE i,
  END OF sub,
  END OF ty,
  tt TYPE STANDARD TABLE OF ty
     WITH EMPTY KEY.`,
    output: `TYPES:
  BEGIN OF ty,
    a TYPE i,
    BEGIN OF sub,
      b TYPE i,
    END OF sub,
  END OF ty,
  tt TYPE STANDARD TABLE OF ty
     WITH EMPTY KEY.`,
  },
  {
    input: `WRITE: / foo( a = 1 ), bar( a = 1
  b = 2 ).`,
    output: `WRITE:
  / foo( a = 1 ),
  bar(
    a = 1
    b = 2
  ).`,
  },
  {
    input: "DATA: a TYPE i,\r\n      b TYPE i.\r\n",
    output: "DATA:\r\n  a TYPE i,\r\n  b TYPE i.\r\n",
  },
  {
    input: `CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    EVENTS changed EXPORTING VALUE(a) TYPE i
      VALUE(b) TYPE i OPTIONAL.
    METHODS foo ABSTRACT IMPORTING !a   TYPE i
                         VALUE(bcd) TYPE i DEFAULT 2
                         c TYPE i OPTIONAL PREFERRED PARAMETER a
               EXPORTING d TYPE i CHANGING e TYPE i
               RAISING cx_static_check RESUMABLE(cx_dynamic_check).
    METHODS: bar IMPORTING a TYPE i RETURNING VALUE(r) TYPE i, moo
      EXCEPTIONS failed other,
      on_event FOR EVENT changed OF lcl
        IMPORTING a b.
ENDCLASS.`,
    output: `CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    EVENTS changed
      EXPORTING
        VALUE(a) TYPE i
        VALUE(b) TYPE i OPTIONAL.
    METHODS foo ABSTRACT
      IMPORTING
        !a TYPE i
        VALUE(bcd) TYPE i DEFAULT 2
        c TYPE i OPTIONAL
        PREFERRED PARAMETER a
      EXPORTING
        d TYPE i
      CHANGING
        e TYPE i
      RAISING
        cx_static_check
        RESUMABLE(cx_dynamic_check).
    METHODS:
      bar IMPORTING a TYPE i RETURNING VALUE(r) TYPE i,
      moo
        EXCEPTIONS
          failed
          other,
      on_event FOR EVENT changed OF lcl
        IMPORTING
          a
          b.
ENDCLASS.`,
  },
];

describe("Rule: block_indentation, full format, chains and definitions", () => {
  for (const test of fixesChains) {
    it(JSON.stringify(test.input), () => {
      const rule = new BlockIndentation();
      rule.setConfig(full);
      testRuleFixAll(test.input, test.output, rule);
      expect(findIssues(test.output, full).length).to.equal(0);
    });
  }
});

testRule(good.map(abap => ({abap, cnt: 0})), BlockIndentation, undefined, "block_indentation, no issues");
testRuleFix(fixes, BlockIndentation);
testRule(goodFull.map(abap => ({abap, cnt: 0})), BlockIndentation, full, "block_indentation, full format, no issues");
testRuleFix(fixesFull, BlockIndentation, full, "block_indentation, full format, fixes");
// a chain has an issue for each of its parts, see fixesChains
testRuleFix(fixes.filter(f => f.input.startsWith("WRITE:") === false).map(f => ({...f, output: f.output.replace("price  = 2", "price = 2")})), BlockIndentation, full,
            "block_indentation, full format, fixes of the default");

describe("Rule: block_indentation", () => {

  for (const test of [...bad, ...badFull.map(b => ({...b, conf: full}))] as (typeof bad[0] & {conf?: BlockIndentationConf})[]) {
    it(JSON.stringify(test.abap) + (test.conf ? ", full format" : ""), () => {
      const issues = findIssues(test.abap, test.conf);
      expect(issues.map(i => i.getMessage())).to.deep.equal([test.message]);
      expect(issues[0].getStart().getRow()).to.equal(test.row);
      expect(issues[0].getStart().getCol()).to.equal(test.col);
      expect(issues[0].getDefaultFix()).to.not.equal(undefined);
    });
  }

  it("full format is off by default", () => {
    for (const abap of ["a   = 1 .", "IF a = 1\n    AND b = 2.\nENDIF.", "CALL FUNCTION 'FOO' EXPORTING a = 1\n  b = 2."]) {
      expect(findIssues(abap).length).to.equal(0);
      expect(findIssues(abap, full).length).to.equal(1);
    }
  });

  it("on by default", () => {
    const file = new MemoryFile("zfoo.prog.abap", "foo( a = 1\n  b = 2 ).");
    const issues = new Registry().addFile(file).parse().findIssues();
    expect(issues.filter(i => i.getKey() === "block_indentation").length).to.equal(1);
  });

  it("no fix if a comment is between the name and the value", () => {
    const issues = findIssues("foo(\n  a = \" comment\n    1\n).");
    expect(issues.length).to.equal(1);
    expect(issues[0].getDefaultFix()).to.equal(undefined);
  });

  it("examples of the documentation", () => {
    const metadata = new BlockIndentation().getMetadata();
    expect(findIssues(metadata.badExample!).length).to.equal(1);
    expect(findIssues(metadata.goodExample!).length).to.equal(0);
  });

});
