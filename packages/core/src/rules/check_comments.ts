import {Issue} from "../issue";
import {Comment} from "../abap/2_statements/statements/_statement";
import {BasicRuleConfig} from "./_basic_rule_config";
import {ABAPRule} from "./_abap_rule";
import {IRuleMetadata, RuleTag} from "./_irule";
import {ABAPFile} from "../abap/abap_file";
import {EditHelper} from "../edit_helper";

export class CheckCommentsConf extends BasicRuleConfig {
  /** Allows the use of end-of-line comments. */
  public allowEndOfLine: boolean = false;
  public maxIssuesPerFile: number | undefined = 10;
  /** Regular expressions matching comment text that is not allowed, case insensitive.
   * The quickfix removes the entire comment. */
  public forbiddenPatterns: string[] = [];
  /** Require a space after the opening quote in comments, e.g. " comment instead of "comment.
   * ABAP Doc ("!), pseudo comments ("#EC) and pragmas ("##) are exempt. */
  public requireSpaceAfterQuote: boolean = false;
}

enum IssueType {
  EndOfLine,
  ForbiddenPattern,
  MissingSpace,
}
export class CheckComments extends ABAPRule {
  private conf = new CheckCommentsConf();

  public getMetadata(): IRuleMetadata {
    return {
      key: "check_comments",
      title: "Check Comments",
      shortDescription: `
Various checks for comment usage.`,
      extendedInformation: `
Detects end of line comments. Comments starting with "#EC" or "##" are ignored

https://github.com/SAP/styleguides/blob/main/clean-abap/CleanABAP.md#put-comments-before-the-statement-they-relate-to`,
      tags: [RuleTag.Styleguide, RuleTag.SingleFile],
      badExample: `WRITE 2. " descriptive comment`,
      goodExample: `" descriptive comment\nWRITE 2.`,
    };
  }

  private getDescription(issueType: IssueType): string {
    switch (issueType) {
      case IssueType.EndOfLine: return `Do not use end of line comments - move comment to previous row instead`;
      case IssueType.ForbiddenPattern: return `Comment matches a forbidden pattern - remove the comment`;
      case IssueType.MissingSpace: return `Add a space after the comment quote`;
      default: return "";
    }
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: CheckCommentsConf) {
    this.conf = conf;
  }

  public runParsed(file: ABAPFile): Issue[] {
    const issues: Issue[] = [];
    const rows = file.getRawRows();

    let max = this.getConfig().maxIssuesPerFile;
    if (max === undefined || max < 1) {
      max = 10;
    }

    const commentRows: number[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.trim().startsWith("*") || row.trim().startsWith(`"`)) {
        commentRows.push(i);
      }
    }
    const statements = file.getStatements();
    const forbidden = (this.conf.forbiddenPatterns ?? []).map(pattern => new RegExp(pattern, "i"));
    for (const statement of statements) {
      if (!(statement.get() instanceof Comment)) {
        continue;
      }
      const text = statement.getFirstToken().getStr();
      if (forbidden.some(regex => regex.test(text))) {
        issues.push(Issue.atStatement(file, statement, this.getDescription(IssueType.ForbiddenPattern),
                                      this.getMetadata().key, this.conf.severity,
                                      EditHelper.deleteStatement(file, statement)));
      } else if (this.conf.requireSpaceAfterQuote === true
          && text.startsWith(`"`) && text.length > 1
          && !text.startsWith(`"!`) && !text.startsWith(`"#EC`) && !text.startsWith(`"##`)
          && !/^"\s/.test(text)) {
        issues.push(Issue.atStatement(file, statement, this.getDescription(IssueType.MissingSpace),
                                      this.getMetadata().key, this.conf.severity));
      }
      if (issues.length >= max) {
        return issues;
      }
    }
    if (this.conf.allowEndOfLine === true) {
      return issues;
    }
    for (let i = statements.length - 1; i >= 0; i--) {
      const statement = statements[i];
      if (statement.get() instanceof Comment && !commentRows.includes(statement.getStart().getRow() - 1)) {
        if (statement.getFirstToken().getStr().startsWith(`"#EC`)
            || statement.getFirstToken().getStr().startsWith(`"##`)) {
          continue;
        }
        issues.push(
          Issue.atStatement(
            file,
            statement,
            this.getDescription(IssueType.EndOfLine),
            this.getMetadata().key,
            this.conf.severity));
        if (issues.length >= max) {
          break;
        }
      }
    }
    return issues;
  }
}