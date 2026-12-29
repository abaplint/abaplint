import {expect} from "chai";
import {Config} from "../../src/config";
import {MemoryFile} from "../../src/files/memory_file";
import {Issue} from "../../src/issue";
import {Registry} from "../../src/registry";
import {ABAPLanguageVersion, ABAPLanguageVersionConf} from "../../src/rules";

const FIELDS: {[type: string]: string} = {
  clas: "UNICODE",
  intf: "UNICODE",
  prog: "UCCHECK",
  fugr: "UCCHECK",
  bdef: "ABAP_LANGU_VERSION",
};

function run(type: string, content: string, version: unknown = "v758", reportStandard = false): Issue[] {
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${type.toUpperCase()}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DATA>
    ${content}
   </DATA>
  </asx:values>
 </asx:abap>
</abapGit>`;
  const config = Config.getDefault().get();
  config.syntax.version = version as typeof config.syntax.version;
  const reg = new Registry(new Config(JSON.stringify(config))).addFile(new MemoryFile(`zfoo.${type}.xml`, xml)).parse();
  const rule = new ABAPLanguageVersion();
  const conf = new ABAPLanguageVersionConf();
  conf.reportStandard = reportStandard;
  rule.setConfig(conf);
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

const keyUser = {release: "v758", language: "KeyUser"};

describe("Rule: abap_language_version", () => {
  for (const [type, field] of Object.entries(FIELDS)) {
    it(type + ", cloud object, checked as Standard ABAP", () => {
      const issues = run(type, `<${field}>5</${field}>`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.equal(
        "The language version of the object is ABAP for Cloud Development, but it is checked as Standard ABAP");
      expect(issues[0].getStart().getRow()).to.equal(6);
    });

    it(type + ", same version", () => {
      expect(run(type, `<${field}>X</${field}>`)).to.deep.equal([]);
      expect(run(type, `<${field}>5</${field}>`, "Cloud")).to.deep.equal([]);
      expect(run(type, `<${field}>2</${field}>`, keyUser)).to.deep.equal([]);
    });
  }

  it("key user object, checked as Standard ABAP and as cloud", () => {
    expect(run("clas", "<UNICODE>2</UNICODE>").length).to.equal(1);
    expect(run("clas", "<UNICODE>2</UNICODE>", "Cloud").length).to.equal(1);
  });

  it("cloud object, checked for key users", () => {
    expect(run("clas", "<UNICODE>5</UNICODE>", keyUser).length).to.equal(1);
  });

  it("standard object, checked as cloud, only with the option", () => {
    expect(run("clas", "<UNICODE>X</UNICODE>", "Cloud")).to.deep.equal([]);
    expect(run("clas", "<UNICODE>X</UNICODE>", "Cloud", true).length).to.equal(1);
    expect(run("clas", "<UNICODE>X</UNICODE>", "v758", true)).to.deep.equal([]);
  });

  it("function group, one issue for all programs", () => {
    expect(run("fugr", "<UCCHECK>5</UCCHECK>\n<UCCHECK>5</UCCHECK>").length).to.equal(1);
  });

  it("without the field, or an unknown value", () => {
    expect(run("clas", "")).to.deep.equal([]);
    expect(run("clas", "<UNICODE></UNICODE>")).to.deep.equal([]);
    expect(run("clas", "<UNICODE>7</UNICODE>")).to.deep.equal([]);
  });

  it("other object types", () => {
    expect(run("sia6", "<ABAP_LANGU_VERSION>5</ABAP_LANGU_VERSION>")).to.deep.equal([]);
  });

  it("open-abap", () => {
    expect(run("clas", "<UNICODE>5</UNICODE>", "open-abap")).to.deep.equal([]);
  });
});
