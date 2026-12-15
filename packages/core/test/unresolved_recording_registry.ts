import {expect} from "chai";
import {Registry} from "../src/registry";
import {MemoryFile} from "../src/files/memory_file";
import {UnresolvedRecordingRegistry} from "../src/unresolved_recording_registry";

describe("UnresolvedRecordingRegistry", () => {

  it("lists the type and name of each lookup that found nothing, and only those", async () => {
    const reg = new Registry().addFile(new MemoryFile("zcl_foo.clas.abap", `CLASS zcl_foo DEFINITION PUBLIC.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`));
    const recorder = new UnresolvedRecordingRegistry(reg);

    expect(recorder.getObject("INTF", "ZCL_FOO")).to.equal(undefined);
    expect(recorder.getObject("CLAS", "zcl_foo")).to.equal(reg.getObject("CLAS", "ZCL_FOO"));
    expect(recorder.getObject("CLAS", "zcl_bar")).to.equal(undefined);
    expect(recorder.getObject(undefined, "ZCL_FOO")).to.equal(undefined);
    expect(recorder.getObject("CLAS", undefined)).to.equal(undefined);

    expect(recorder.listUnresolved()).to.deep.equal([{type: "INTF", name: "ZCL_FOO"}, {type: "CLAS", name: "zcl_bar"}]);
  });

});
