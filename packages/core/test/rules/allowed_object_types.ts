import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {AllowedObjectTypes, AllowedObjectTypesConf} from "../../src/rules";
import {Issue} from "../../src/issue";

const xml = (serializer: string, values: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>${values}</asx:values>
 </asx:abap>
</abapGit>`;

const tabl = (name: string) => xml("LCL_OBJECT_TABL", `
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>`);

const sicf = (url: string) => xml("LCL_OBJECT_SICF", `
   <URL>${url}</URL>
   <ICFSERVICE>
    <ICF_NAME>ZFOO</ICF_NAME>
   </ICFSERVICE>`);

const clas = `CLASS zcl_foo DEFINITION PUBLIC.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`;

const files: {[name: string]: MemoryFile} = {
  clas: new MemoryFile("zcl_foo.clas.abap", clas),
  table1: new MemoryFile("zfoo_t_01.tabl.xml", tabl("ZFOO_T_01")),
  table2: new MemoryFile("zfoo_t_02.tabl.xml", tabl("ZFOO_T_02")),
  sicf1: new MemoryFile("zfoo                     aba643b150c02b2e28e7a7e17.sicf.xml", sicf("/sap/bc/zfoo/")),
  sicf2: new MemoryFile("zfoo                     0ec96042f38e7e75ceadd96a5.sicf.xml", sicf("/sap/bc/other/zfoo/")),
};

function run(file: string, config?: Partial<AllowedObjectTypesConf>): Issue[] {
  const reg = new Registry().addFile(files[file]).parse();
  const rule = new AllowedObjectTypes();
  if (config) {
    const conf = new AllowedObjectTypesConf();
    rule.setConfig(Object.assign(conf, config));
  }
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

describe("test allowed_object_types rule", () => {

  it("default configuration, nothing reported", () => {
    expect(run("clas").length).to.equal(0);
    expect(run("table1").length).to.equal(0);
  });

  it("type allowed", () => {
    expect(run("clas", {allowed: ["CLAS", "INTF"]}).length).to.equal(0);
  });

  it("type not allowed", () => {
    const issues = run("table1", {allowed: ["CLAS", "INTF"]});
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Object type TABL not allowed");
  });

  it("allowedNames undefined, as in a configuration written before the option", () => {
    expect(run("table1", {allowed: ["CLAS"], allowedNames: undefined}).length).to.equal(1);
    expect(run("clas", {allowed: ["CLAS"], allowedNames: undefined}).length).to.equal(0);
  });

  it("named object of a type that is not allowed", () => {
    const config = {allowed: ["CLAS", "INTF"], allowedNames: {"TABL": ["^zfoo_t_01$"]}};
    expect(run("table1", config).length).to.equal(0);
  });

  it("another object of that type is reported, the message names the accepted names", () => {
    const config = {allowed: ["CLAS", "INTF"], allowedNames: {"TABL": ["^zfoo_t_01$"]}};
    const issues = run("table2", config);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Object type TABL not allowed, except for names matching ^zfoo_t_01$");
  });

  it("a name listed for one type does not accept another type", () => {
    const config = {allowed: ["INTF"], allowedNames: {"TABL": ["^zcl_foo$", "^zfoo"]}};
    expect(run("clas", config).length).to.equal(1);
  });

  it("the type key is case insensitive", () => {
    const config = {allowed: ["CLAS"], allowedNames: {"tabl": ["^ZFOO_T_01$"]}};
    expect(run("table1", config).length).to.equal(0);
    expect(run("table2", config).length).to.equal(1);
  });

  it("allowedNames without allowed, only the named objects pass", () => {
    const config = {allowed: [], allowedNames: {"TABL": ["^zfoo_t_01$"]}};
    expect(run("table1", config).length).to.equal(0);
    expect(run("table2", config).length).to.equal(1);
    expect(run("clas", config).length).to.equal(1);
  });

  it("SICF, matched by the URL of the service", () => {
    const config = {allowed: ["CLAS"], allowedNames: {"SICF": ["^/sap/bc/zfoo/$"]}};
    expect(run("sicf1", config).length).to.equal(0);
    expect(run("sicf2", config).length).to.equal(1);
  });

  it("SICF, not allowed without a name", () => {
    expect(run("sicf1", {allowed: ["CLAS"]}).length).to.equal(1);
  });

});
