import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";
import {UncatchableDuplicateKey} from "../../src/rules";
import {testRule} from "./_utils";

const types = `TYPES: BEGIN OF ty_row,
         id   TYPE i,
         name TYPE string,
       END OF ty_row.
TYPES ty_standard TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
TYPES ty_sorted TYPE SORTED TABLE OF ty_row WITH UNIQUE KEY id.
TYPES ty_hashed TYPE HASHED TABLE OF ty_row WITH UNIQUE KEY id.
TYPES ty_sorted_non_unique TYPE SORTED TABLE OF ty_row WITH NON-UNIQUE KEY id.
TYPES ty_secondary TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY
  WITH UNIQUE SORTED KEY by_name COMPONENTS name.
`;

const form = (body: string) => types + "FORM run.\n" + body + "\nENDFORM.";

const assign = (declarations: string, statement: string, handler = "  CATCH cx_root.") =>
  form(declarations + "\nTRY.\n    " + statement + "\n" + handler + "\nENDTRY.");

const tests = [
  {abap: "parser error.", cnt: 0},

  // a unique primary key
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src."), cnt: 1},
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_hashed.", "lt_dst = lt_src."), cnt: 1},
  {abap: assign("DATA lt_src TYPE ty_sorted_non_unique.\nDATA lt_dst TYPE ty_hashed.", "lt_dst = lt_src."), cnt: 1},
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src.",
                "  CATCH cx_sy_itab_duplicate_key."), cnt: 1},
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src.",
                "  CATCH cx_sy_conversion_error cx_dynamic_check INTO DATA(lx)."), cnt: 1},
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src.",
                "  CATCH cx_sy_conversion_error.\n  CATCH cx_sy_itab_error."), cnt: 1},
  // field symbols
  {abap: assign("FIELD-SYMBOLS <lt_src> TYPE ty_standard.\nFIELD-SYMBOLS <lt_dst> TYPE ty_sorted.", "<lt_dst> = <lt_src>."), cnt: 1},
  // a unique secondary key
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_secondary.", "lt_dst = lt_src."), cnt: 1},
  // nested in the TRY block, reported once
  {abap: form(`DATA lt_src TYPE ty_standard.
DATA lt_dst TYPE ty_sorted.
TRY.
    TRY.
        IF lt_src IS NOT INITIAL.
          lt_dst = lt_src.
        ENDIF.
      CATCH cx_sy_itab_duplicate_key.
    ENDTRY.
  CATCH cx_root.
ENDTRY.`), cnt: 1},

  // not inside a TRY, or in its CATCH
  {abap: form("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.\nlt_dst = lt_src."), cnt: 0},
  {abap: form(`DATA lt_src TYPE ty_standard.
DATA lt_dst TYPE ty_sorted.
TRY.
    CLEAR lt_dst.
  CATCH cx_root.
    lt_dst = lt_src.
ENDTRY.`), cnt: 0},
  // other exception classes
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src.",
                "  CATCH cx_sy_conversion_error."), cnt: 0},
  // no unique key in the target
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted_non_unique.", "lt_dst = lt_src."), cnt: 0},
  {abap: assign("DATA lt_src TYPE ty_sorted.\nDATA lt_dst TYPE ty_standard.", "lt_dst = lt_src."), cnt: 0},
  // the source has a unique key of the same components
  {abap: assign("DATA lt_src TYPE ty_sorted.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src."), cnt: 0},
  {abap: assign("DATA lt_src TYPE ty_sorted.\nDATA lt_dst TYPE ty_hashed.", "lt_dst = lt_src."), cnt: 0},
  // not a table
  {abap: assign("DATA lv_src TYPE i.\nDATA lv_dst TYPE i.", "lv_dst = lv_src."), cnt: 0},
  // other statements are not checked
  {abap: assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = CORRESPONDING #( lt_src )."), cnt: 0},
];

testRule(tests, UncatchableDuplicateKey);

describe("Rule uncatchable_duplicate_key, message and position", () => {
  it("reports the assignment", () => {
    const abap = assign("DATA lt_src TYPE ty_standard.\nDATA lt_dst TYPE ty_sorted.", "lt_dst = lt_src.");
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const issues = new UncatchableDuplicateKey().initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("ITAB_DUPLICATE_KEY");
    expect(issues[0].getStart().getRow()).to.equal(abap.split("\n").findIndex(l => l.includes("lt_dst = lt_src.")) + 1);
    expect(issues[0].getStart().getCol()).to.equal(5);
  });
});
