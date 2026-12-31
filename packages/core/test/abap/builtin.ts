import {expect} from "chai";
import {BasicTypes, BuiltIn} from "../../src";

describe("builtin", () => {
  it("to upper, default parameter", async () => {
    const method = BuiltIn.searchBuiltin("TO_UPPER");
    expect(method).to.not.equals(undefined);
    expect(method!.getParameters().getDefaultImporting()).to.equal("VAL");
  });

  it("result types that do not depend on the arguments", async () => {
    for (const name of ["to_upper", "BOOLC", "CMAX", "CMIN", "MATCH"]) {
      expect(BuiltIn.fixedResultType(name), name).to.be.instanceOf(BasicTypes.StringType);
    }
    for (const name of ["strlen", "LINES", "CHAR_OFF", "LINE_INDEX"]) {
      expect(BuiltIn.fixedResultType(name), name).to.be.instanceOf(BasicTypes.IntegerType);
    }
    for (const name of ["ABS", "NMAX", "SIN", "XSDBOOL", "NOT_BUILTIN"]) {
      expect(BuiltIn.fixedResultType(name), name).to.equal(undefined);
    }
  });
});