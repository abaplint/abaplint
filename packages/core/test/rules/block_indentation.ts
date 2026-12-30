import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {BlockIndentation, BlockIndentationConf} from "../../src/rules";
import {Issue} from "../../src/issue";
import {testRule, testRuleFix} from "./_utils";

const enabled: BlockIndentationConf = {...new BlockIndentationConf(), enabled: true};

function findIssues(abap: string, conf = enabled): readonly Issue[] {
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

testRule(good.map(abap => ({abap, cnt: 0})), BlockIndentation, enabled, "block_indentation, no issues");
testRuleFix(fixes, BlockIndentation, enabled);

describe("Rule: block_indentation", () => {

  for (const test of bad) {
    it(JSON.stringify(test.abap), () => {
      const issues = findIssues(test.abap);
      expect(issues.map(i => i.getMessage())).to.deep.equal([test.message]);
      expect(issues[0].getStart().getRow()).to.equal(test.row);
      expect(issues[0].getStart().getCol()).to.equal(test.col);
      expect(issues[0].getDefaultFix()).to.not.equal(undefined);
    });
  }

  it("off by default", () => {
    expect(findIssues("foo( a = 1\n  b = 2 ).", new BlockIndentationConf()).length).to.equal(0);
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
