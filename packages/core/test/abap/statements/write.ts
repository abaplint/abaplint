import {expect} from "chai";
import {getStatements, statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "WRITE 'foobar'.",
  "WRITE / 'hello'.",
  "WRITE lv_row TO lv_char.",
  "write lc_val to lv_time USING EDIT MASK '__:__:__'.",
  "WRITE lv_flag AS CHECKBOX INPUT OFF NO-GAP.",
  "WRITE lv_value TO lv_value_c EXPONENT 0 NO-GROUPING NO-SIGN.",
  "WRITE pv_qty UNIT pv_uom TO lv_text1.",
  "write <item> to lv_value no-grouping no-sign decimals 10.",
  "WRITE AT /10 'sdf'.",
  "write coltext to header_text(4) as icon left-justified.",
  "write lv_foo no-gap.",
  "WRITE 'Hello' COLOR 6.",
  "WRITE (3) ''NO-GAP.",
  "write /(100) 'foobar'.",
  "WRITE foo COLOR 1 INTENSIFIED.",
  "write mark as checkbox.",
  "WRITE foo INPUT ON.",
  "write line_horizontal_line as line no-gap.",
  "write sym_minus_box as symbol no-gap.",
  "write /(100) 'foobar' color = 4.",
  "write l_intern_date to l_extern_date mm/dd/yyyy.",
  "write at 52 'sdf' color = 2 inverse.",
  "write lv_int_value to lv_ext_value exponent lv_exponent.",
  "WRITE AT 10 'sdf'.",
  "WRITE 25 'hello'.",
  "WRITE (4) lv_var NO-GAP.",
  "WRITE /.",
  "write l_x right-justified to ls_dump.",
  "WRITE space COLOR 2 INTENSIFIED OFF.",
  "write lv_val to lv_res currency lv_cur round lv_round no-sign no-zero.",
  "WRITE lv_date DD/MM/YYYY.",
  "WRITE lv_time ENVIRONMENT TIME FORMAT.",
  "write / lv_ts time zone sy-zonlo.",
  "write icon_message_error as icon hotspot.",
  "write / lv_foo under text-001.",
  "write 60(1) sy-vline.",
  "write /3(50) sdf.",
  "write at /(20) wa_str-name.",
  "WRITE 'hello' HOTSPOT COLOR 5 INVERSE ON.",
  "write 2(50) text-003 color 3 intensified on.",
  "WRITE AT (len) fill COLOR 3.",
  "write lv_val to lv_ext style lv_style no-zero no-sign.",
  "WRITE / lv_bar INPUT.",
  "WRITE icon_tools AS ICON HOTSPOT ON COLOR COL_NORMAL.",
  "write val to text(len) using no edit mask.",
  "WRITE AT (lv_at) lv_name COLOR COL_HEADING QUICKINFO lv_info.",
  "WRITE 1(4) 'FOO' CENTERED.",
  "WRITE ('CL_FOO=>BAR') TO lv_value.",
  "WRITE AT 125(6) foo-bar COLOR COL_POSITIVE CENTERED.",
  "WRITE / 'bar' INTENSIFIED.",
  "write at GI_GEN_H_MSG-HOTSPOT_COL ICON_REPLACE as icon.",
  "WRITE value CURRENCY cur TO s.",
  "WRITE AT (length) lv_text COLOR = var1 INTENSIFIED = var2 HOTSPOT = var3.",
  "WRITE (16) foo COLOR = r INVERSE = i.",
  "WRITE 'sdf' TO table INDEX index.",
  "WRITE AT pos(length) symbol AS SYMBOL NO-GAP.",
  "WRITE AT lv_pos(4) lv_icon AS ICON.",
  "WRITE AT / moo.",
  "WRITE AT /20 moo.",
  "write (*) l_line2.",
  "WRITE AT /pos foo.",
  "WRITE AT <baubles_memory>-position_x(1) 'hello'.",
  "WRITE AT ls_output-field(ls_len-outputlen) <l_fs> NO-GAP.",
  "WRITE AT lv_position_x(1) 'o' COLOR COL_TOTAL INTENSIFIED ON INVERSE OFF FRAMES OFF.",
  "WRITE |<td>{ lv_date DATE = USER }</td>|.",
  "WRITE |<td>{ lv_time TIME = USER }</td>|.",
  "WRITE |<td>{ lv_date DATE = ENVIRONMENT }</td>|.",
  "WRITE |<td>{ lv_time TIME = ENVIRONMENT }</td>|.",
  "WRITE |{ g_name WIDTH = 30 }|.",
  "WRITE <moo>+<offs>-end-end.",
  "write at 5(ls_structure-field) 'hello world'.",
  "WRITE foo COLOR OFF INTENSIFIED.",
  "WRITE (6)sy-sysid.",
  "WRITE |{ bar DECIMALS = 0 ALIGN = RIGHT WIDTH = 15 }|.",
  "WRITE AT /.",
  "WRITE AT / 'sdf'.",
  "WRITE AT / 'sdf' AS LINE.",
  "WRITE AT / 'sdf' COLOR 3.",
  `WRITE (variable) TO var-txt(len).`,
  `WRITE (var) TO dr-txt LEFT-JUSTIFIED.`,
  `WRITE / <pnumber>.`,
  `WRITE / (10) moo.`,
  `WRITE / (10) <pnumber>.`,
  `WRITE |{ float EXPONENT = 0 DECIMALS = foo-bar NUMBER = RAW }|.`,
  `WRITE / |{ lv_f STYLE = ENGINEERING DECIMALS = 2 }|.`,
  `WRITE / |{ lv_f STYLE = ENGINEERING WIDTH = 15 ALIGN = RIGHT }|.`,
  `WRITE / |{ lv_f STYLE = SCIENTIFIC DECIMALS = 2 }|.`,
  `WRITE / |{ lv_f STYLE = SCIENTIFIC EXPONENT = 2 }|.`,
  `WRITE / |{ lv_f DECIMALS = 2 STYLE = SCIENTIFIC PAD = '0' }|.`,
  `WRITE / |{ lv_f STYLE = lv_style }|.`,
];

statementType(tests, "WRITE", Statements.Write);

const versionsFail = [
  {abap: `WRITE 'foobar'.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "WRITE");

const keyUserFail = [
  {abap: `WRITE lv.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
  {abap: `WRITE lv TO lv2.`, rel: Release.Newest, langVer: LanguageVersion.KeyUser},
];

statementVersionFail(keyUserFail, "WRITE KeyUser restrictions");

// chained, with no space between the comma and the following "("
const chained = [
  {abap: `WRITE: / 'Download:',(150) file.`, count: 2},
  {abap: `WRITE: / 'a' NO-GAP,(50) 'b'.`, count: 2},
  {abap: `WRITE: / '|' NO-GAP,(50) 'x' NO-GAP,
         '|' NO-GAP,(23) file NO-GAP.`, count: 4},
  {abap: `WRITE: / 'a',/10(20) b.`, count: 2},
  {abap: `WRITE: 'a',10(5) b.`, count: 2},
  {abap: `WRITE: 'a',/(20) b.`, count: 2},
  {abap: `WRITE:(10) 'a',(20) b.`, count: 2},
  {abap: `WRITE: 'a',(name).`, count: 2},
];

describe("WRITE chained, offset/length directly after comma", () => {
  for (const c of chained) {
    it(c.abap, () => {
      const statements = getStatements(c.abap);
      expect(statements.length).to.equal(c.count);
      for (const s of statements) {
        expect(s.get()).to.be.instanceof(Statements.Write);
      }
    });
  }
});
