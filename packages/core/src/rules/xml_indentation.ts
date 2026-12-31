import {EditHelper} from "../edit_helper";
import {IFile} from "../files/_ifile";
import {Issue} from "../issue";
import {IObject} from "../objects/_iobject";
import {Position} from "../position";
import {IRegistry} from "../_iregistry";
import {BasicRuleConfig} from "./_basic_rule_config";
import {IRule, IRuleMetadata, RuleTag} from "./_irule";

export class XMLIndentationConf extends BasicRuleConfig {
}

interface ILineStart {
  /** number of open elements at the start of the line */
  depth: number;
  /** the line starts inside a tag, a comment or a CDATA section */
  inMarkup: boolean;
}

export class XMLIndentation implements IRule {

  private conf = new XMLIndentationConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "xml_indentation",
      title: "XML indentation",
      shortDescription: "Checks that each line of an abapGit XML file is indented by one blank per level",
      extendedInformation: `abapGit writes its XML files with one blank of indentation per element level.
On a pull it compares the file it serializes from the system with the file in the repository byte by byte,
so a line indented another way shows as a difference on every pull, although the content is the same.

Only files with the root element abapGit are checked, and only lines that start with a tag;
text that continues a value on the next line is left alone.`,
      tags: [RuleTag.Whitespace, RuleTag.Quickfix, RuleTag.SingleFile],
      badExample: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZFOO</NAME>
       </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`,
      goodExample: `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_PROG" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <PROGDIR>
    <NAME>ZFOO</NAME>
   </PROGDIR>
  </asx:values>
 </asx:abap>
</abapGit>`,
    };
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: XMLIndentationConf) {
    this.conf = conf;
  }

  public initialize(_reg: IRegistry) {
    return this;
  }

  public run(obj: IObject): Issue[] {
    const file = obj.getXMLFile();
    if (file === undefined) {
      return [];
    }

    let raw = file.getRaw();
    const bom = raw.startsWith("﻿") ? 1 : 0;
    raw = raw.substring(bom);
    if (/^(<\?xml[^>]*\?>\s*)?<abapGit[\s>]/.test(raw) === false) {
      return [];
    }

    const starts = this.scan(raw);
    if (starts === undefined) {
      return [];
    }

    const issues: Issue[] = [];
    const lines = raw.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].replace(/\r$/, "");
      const start = starts[i];
      const trimmed = line.replace(/^[ \t]+/, "");
      if (start.inMarkup === true || trimmed.startsWith("<") === false) {
        continue;
      }

      const expected = trimmed.startsWith("</") ? start.depth - 1 : start.depth;
      const actual = line.length - trimmed.length;
      if (expected < 0 || line.substring(0, actual) === " ".repeat(expected)) {
        continue;
      }

      issues.push(this.createIssue(file, i + 1, i === 0 ? bom : 0, actual, expected));
    }

    return issues;
  }

  /** returns the state at the start of each line, or undefined if the file is not well-formed enough to tell */
  private scan(raw: string): ILineStart[] | undefined {
    const starts: ILineStart[] = [{depth: 0, inMarkup: false}];
    let depth = 0;
    let i = 0;

    const advanceTo = (end: number, markup: boolean) => {
      for (let j = i; j < end; j++) {
        if (raw[j] === "\n") {
          starts.push({depth, inMarkup: markup && j + 1 < end});
        }
      }
      i = end;
    };

    while (i < raw.length) {
      if (raw[i] !== "<") {
        const next = raw.indexOf("<", i);
        advanceTo(next < 0 ? raw.length : next, false);
        continue;
      }

      let close: string;
      if (raw.startsWith("<!--", i)) {
        close = "-->";
      } else if (raw.startsWith("<![CDATA[", i)) {
        close = "]]>";
      } else if (raw.startsWith("<?", i)) {
        close = "?>";
      } else {
        close = ">";
      }

      const end = close === ">" ? this.findTagEnd(raw, i) : raw.indexOf(close, i);
      if (end < 0) {
        return undefined;
      }
      const tag = raw.substring(i, end + close.length);
      advanceTo(end + close.length, true);

      if (close !== ">" || tag.startsWith("<!")) {
        continue;
      } else if (tag.startsWith("</")) {
        depth--;
        if (depth < 0) {
          return undefined;
        }
      } else if (tag.endsWith("/>") === false) {
        depth++;
      }
    }

    return starts;
  }

  /** position of the ">" that ends the tag starting at "start", skipping quoted attribute values */
  private findTagEnd(raw: string, start: number): number {
    let quote: string | undefined = undefined;
    for (let j = start + 1; j < raw.length; j++) {
      const c = raw[j];
      if (quote !== undefined) {
        if (c === quote) {
          quote = undefined;
        }
      } else if (c === "\"" || c === "'") {
        quote = c;
      } else if (c === ">") {
        return j;
      }
    }
    return -1;
  }

  private createIssue(file: IFile, row: number, offset: number, actual: number, expected: number): Issue {
    const start = new Position(row, offset + 1);
    const end = new Position(row, offset + actual + 1);
    const fix = EditHelper.replaceRange(file, start, end, " ".repeat(expected));
    const message = "Indent by " + expected + " blank" + (expected === 1 ? "" : "s") + ", as abapGit writes it";
    return Issue.atRange(file, start, end, message, this.getMetadata().key, this.conf.severity, fix);
  }
}
