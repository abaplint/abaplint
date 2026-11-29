import {expect} from "chai";
import * as Combi from "../../../src/abap/2_statements/combi";
import * as Expressions from "../../../src/abap/2_statements/expressions";
import {getTokens} from "../_utils";
import {Config} from "../../../src/config";

const tests = [
  {c: "sdfsdfds", r: new Expressions.StringTemplate(), e: false},
  {c: "|hello|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ lv_minutes alpha = in width = 2 }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ condense( iv_fnam ) }({ iv_index ALIGN = RIGHT PAD = '0' WIDTH = len })|", r: new Expressions.StringTemplate(), e: true},
  {c: "|sdf{sdf }|", r: new Expressions.StringTemplate(), e: false},
  {c: "|sdf{ sdf}|", r: new Expressions.StringTemplate(), e: false},
  {c: "|{ l_max NUMBER = (cl_abap_format=>n_user) }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ timestamp timestamp = (cl_abap_format=>ts_raw) }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ ls_hu-qty COUNTRY = 'UA ' DECIMALS = 0 }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ c WIDTH = 10 ALIGN = RIGHT PAD = 'x' CASE = UPPER }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ i SIGN = LEFTPLUS ZERO = NO }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ i ZERO = NO WIDTH = 5 }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ i WIDTH = 5 XSD = YES }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ i ZERO = NO NUMBER = USER }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ c CASE = UPPER ALPHA = OUT }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ d DATE = ISO WIDTH = 12 }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ t WIDTH = 12 TIME = ISO }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ i SIGN = (k) }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ i ZERO = (k) }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ c WIDTH = 6 ALIGN = (-1) }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ c WIDTH = 6 ALIGN = (+1) }|", r: new Expressions.StringTemplate(), e: true},
  {c: "|{ c ALIGN = (-k) }|", r: new Expressions.StringTemplate(), e: false},
  {c: "|{ i ZERO = NO ZERO = YES }|", r: new Expressions.StringTemplate(), e: false},
];

describe("Test expression, StringTemplate", () => {
  tests.forEach((test) => {
    const not = test.e === true ? "" : "not ";

    it("\"" + test.c + "\" should " + not + "match " + test.r.getName(), () => {
      const tokens = getTokens(test.c);
      const match = Combi.Combi.run(test.r.getRunnable(), tokens, Config.getDefault().getVersion());
      expect(match !== undefined).to.equals(test.e);
    });
  });
});