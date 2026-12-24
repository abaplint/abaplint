import {expect} from "chai";
import {Config} from "../../src/config";
import {MemoryFile} from "../../src/files/memory_file";
import {IRegistry} from "../../src/_iregistry";
import {Registry} from "../../src/registry";
import {TRANConsistency} from "../../src/rules";

function tranXml(tcode: string, pgmna?: string): string {
  const pgmnaTag = pgmna !== undefined ? `\n    <PGMNA>${pgmna}</PGMNA>` : "";
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TRAN" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <TSTC>
    <TCODE>${tcode}</TCODE>${pgmnaTag}
    <DYPNO>1000</DYPNO>
   </TSTC>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

function fugrXml(name: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_FUGR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <AREAT>${name}</AREAT>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

function runRule(reg: IRegistry) {
  const rule = new TRANConsistency().initialize(reg);
  return reg.getFirstObject() ? rule.run(reg.getFirstObject()!) : [];
}

describe("rule, tran_consistency", () => {
  it("invalid xml", () => {
    const reg = new Registry().addFile(new MemoryFile("zbad.tran.xml", "blah"));
    expect(runRule(reg).length).to.equal(0);
  });

  it("transaction without PGMNA (parameter/OO transaction)", () => {
    const reg = new Registry().addFile(new MemoryFile("zparam.tran.xml", tranXml("ZPARAM")));
    expect(runRule(reg).length).to.equal(0);
  });

  it("report transaction with existing PROG", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zrep.tran.xml", tranXml("ZREP", "ZREPORT")));
    reg.addFile(new MemoryFile("zreport.prog.abap", "WRITE 'hi'."));
    await reg.parseAsync();

    expect(runRule(reg).length).to.equal(0);
  });

  it("report transaction with missing PROG in errorNamespace", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zrep.tran.xml", tranXml("ZREP", "ZMISSING")));
    await reg.parseAsync();

    const issues = runRule(reg);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Program ZMISSING not found");
  });

  it("report transaction referencing standard SAP program outside errorNamespace", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zstd.tran.xml", tranXml("ZSTD", "RSNAST00")));
    await reg.parseAsync();

    expect(runRule(reg).length).to.equal(0);
  });

  it("dialog transaction with existing FUGR", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zfugr.tran.xml", tranXml("ZFUGR", "SAPLZMYFUGR")));
    reg.addFile(new MemoryFile("zmyfugr.fugr.xml", fugrXml("ZMYFUGR")));
    await reg.parseAsync();

    expect(runRule(reg).length).to.equal(0);
  });

  it("dialog transaction with missing FUGR in errorNamespace", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zfugr.tran.xml", tranXml("ZFUGR", "SAPLZMISSING")));
    await reg.parseAsync();

    const issues = runRule(reg);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Function group ZMISSING (program SAPLZMISSING) not found");
  });

  it("dialog transaction referencing standard SAP FUGR outside errorNamespace", async () => {
    const reg = new Registry();
    reg.addFile(new MemoryFile("zstd.tran.xml", tranXml("ZSTD", "SAPLSVIM")));
    await reg.parseAsync();

    expect(runRule(reg).length).to.equal(0);
  });

  it("namespaced function group exists", async () => {
    const raw = Config.getDefault().get();
    raw.syntax.errorNamespace = "^/MYNS/";
    const reg = new Registry(new Config(JSON.stringify(raw)));
    reg.addFile(new MemoryFile("#myns#t1.tran.xml", tranXml("/MYNS/T1", "/MYNS/SAPLFOO")));
    reg.addFile(new MemoryFile("#myns#foo.fugr.xml", fugrXml("/MYNS/FOO")));
    await reg.parseAsync();

    expect(runRule(reg).length).to.equal(0);
  });

  it("namespaced function group missing in errorNamespace", async () => {
    const raw = Config.getDefault().get();
    raw.syntax.errorNamespace = "^/MYNS/";
    const reg = new Registry(new Config(JSON.stringify(raw)));
    reg.addFile(new MemoryFile("#myns#t1.tran.xml", tranXml("/MYNS/T1", "/MYNS/SAPLFOO")));
    await reg.parseAsync();

    const issues = runRule(reg);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal("Function group /MYNS/FOO (program /MYNS/SAPLFOO) not found");
  });

  it("non-TRAN object produces no issues", async () => {
    const reg = new Registry().addFile(new MemoryFile("zreport.prog.abap", "WRITE 'hi'."));
    await reg.parseAsync();

    expect(runRule(reg).length).to.equal(0);
  });
});
