import {expect} from "chai";
import {applyEditSingle} from "../../src/edit_helper";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {XMLIndentation} from "../../src/rules";

const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZFOO</NAME>
    <SUBC>1</SUBC>
    <FIXPT>X</FIXPT>
    <UCCHECK>X</UCCHECK>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>
`;

function run(contents: string, filename = "zfoo.prog.xml") {
  const reg = new Registry().addFile(new MemoryFile(filename, contents)).parse();
  const issues = new XMLIndentation().initialize(reg).run(reg.getFirstObject()!);
  return {reg, issues};
}

describe("rule, xml_indentation", () => {
  it("accepts a file indented by one blank per level", () => {
    expect(run(xml).issues).to.have.length(0);
  });

  it("accepts a file with a byte order mark and CRLF line ends", () => {
    expect(run("﻿" + xml.replace(/\n/g, "\r\n")).issues).to.have.length(0);
  });

  it("reports a closing tag indented too far", () => {
    const {issues} = run(xml.replace("   </PROGDIR>", "       </PROGDIR>"));
    expect(issues).to.have.length(1);
    expect(issues[0].getStart().getRow()).to.equal(10);
    expect(issues[0].getMessage()).to.equal("Indent by 3 blanks, as abapGit writes it");
  });

  it("reports an opening tag without indentation", () => {
    const {issues} = run(xml.replace("    <SUBC>", "<SUBC>"));
    expect(issues).to.have.length(1);
    expect(issues[0].getStart().getRow()).to.equal(7);
    expect(issues[0].getMessage()).to.equal("Indent by 4 blanks, as abapGit writes it");
  });

  it("reports a tab", () => {
    const {issues} = run(xml.replace(" <asx:abap", "\t<asx:abap"));
    expect(issues).to.have.length(1);
    expect(issues[0].getMessage()).to.equal("Indent by 1 blank, as abapGit writes it");
  });

  it("reports each line that differs", () => {
    const {issues} = run(xml.replace("    <NAME>", "  <NAME>").replace("    <FIXPT>", "     <FIXPT>"));
    expect(issues.map(i => i.getStart().getRow())).to.deep.equal([6, 8]);
  });

  it("counts self-closing tags and comments as no level", () => {
    const contents = xml.replace("    <NAME>ZFOO</NAME>", "    <NAME/>\n    <!-- a comment -->\n    <EMPTY />");
    expect(run(contents).issues).to.have.length(0);
  });

  it("skips a text value that continues on the next line", () => {
    const contents = xml.replace("    <NAME>ZFOO</NAME>", "    <NAME>first line\n  second line\nlast line</NAME>");
    expect(run(contents).issues).to.have.length(0);
  });

  it("skips a quoted > in an attribute value", () => {
    const contents = xml.replace("   <PROGDIR>", "   <PROGDIR note=\"a > b\">");
    expect(run(contents).issues).to.have.length(0);
  });

  it("ignores XML files that are not abapGit files", () => {
    const contents = `<?xml version="1.0" encoding="utf-8"?>
<root>
      <child/>
</root>
`;
    expect(run(contents).issues).to.have.length(0);
  });

  it("ignores a file it cannot follow", () => {
    expect(run(xml.replace("  </asx:values>", "  </asx:values>\n</extra>\n</extra>")).issues).to.have.length(0);
  });

  it("reindents the line with its quick fix", () => {
    const {reg, issues} = run("﻿" + xml.replace("   </PROGDIR>", "       </PROGDIR>"));
    expect(issues).to.have.length(1);
    applyEditSingle(reg, issues[0].getDefaultFix()!);

    expect(reg.getFileByName("zfoo.prog.xml")!.getRaw()).to.equal("﻿" + xml);
    const afterFix = new XMLIndentation().initialize(reg).run(reg.getFirstObject()!);
    expect(afterFix).to.have.length(0);
  });

  it("adds a missing indentation with its quick fix", () => {
    const {reg, issues} = run(xml.replace("    <SUBC>", "<SUBC>"));
    applyEditSingle(reg, issues[0].getDefaultFix()!);
    expect(reg.getFileByName("zfoo.prog.xml")!.getRaw()).to.equal(xml);
  });
});
