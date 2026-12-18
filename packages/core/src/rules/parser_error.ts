import {Issue} from "../issue";
import {Unknown, MacroRecursion} from "../abap/2_statements/statements/_statement";
import {BasicRuleConfig} from "./_basic_rule_config";
import {STATEMENT_MAX_TOKENS, STATEMENT_MAX_OPERATORS, STATEMENT_MAX_LENGTH, countOperators, statementLength} from "../abap/2_statements/statement_parser";
import {IRule, RuleTag} from "./_irule";
import {Release, releaseAtLeast} from "../version";
import {ABAPObject} from "../objects/_abap_object";
import {IRegistry} from "../_iregistry";
import {IObject} from "../objects/_iobject";
import {StatementNode} from "../abap/nodes";

export class ParserErrorConf extends BasicRuleConfig {
}

export class ParserError implements IRule {
  private conf = new ParserErrorConf();
  protected reg: IRegistry;

  public getMetadata() {
    return {
      key: "parser_error",
      title: "Parser error",
      shortDescription: `Checks for syntax not recognized by abaplint.

See recognized syntax at https://syntax.abaplint.org`,
      extendedInformation: `Up to 7.40 it also reports a statement longer than 28000 characters, condensed
(comments and pragmas left out, whitespace reduced to one blank), which a 7.40 system refuses. Later
releases accept longer statements, there the length is not reported.`,
      tags: [RuleTag.Syntax, RuleTag.SingleFile],
    };
  }

  public initialize(reg: IRegistry) {
    this.reg = reg;
    return this;
  }

  public getConfig() {
    return this.conf;
  }

  public setConfig(conf: ParserErrorConf) {
    this.conf = conf;
  }

  /** the 28 kilobyte limit of a statement is measured on 7.40, later releases accept longer statements */
  private checkLength(): boolean {
    return releaseAtLeast(this.reg.getConfig().getRelease(), Release.v750) === false;
  }

  private tooLong(statement: StatementNode): boolean {
    // an empty statement or a lone pragma has no tokens to point at
    return statement.getTokens().length > 0 && statementLength(statement.getTokens()) > STATEMENT_MAX_LENGTH;
  }

  public run(obj: IObject): readonly Issue[] {
    const issues: Issue[] = [];

    issues.push(...obj.getParsingIssues());

    if (obj instanceof ABAPObject) {
      for (const file of obj.getABAPFiles()) {

        const checkLength = this.checkLength();
        for (const statement of file.getStatements()) {
          if (checkLength === true && this.tooLong(statement)) {
            const message = "Statement too long, refactor statement";
            issues.push(Issue.atToken(file, statement.getTokens()[0], message, this.getMetadata().key, this.conf.severity));
          } else if (statement.get() instanceof Unknown) {
            if (statement.getTokens().length > STATEMENT_MAX_TOKENS
                || countOperators(statement.getTokens()) > STATEMENT_MAX_OPERATORS) {
              const message = "Statement too long, refactor statement";
              const issue = Issue.atToken(file, statement.getTokens()[0], message, this.getMetadata().key, this.conf.severity);
              issues.push(issue);
            } else {
              const tok = statement.getFirstToken();
              const message = "Statement does not exist in the configured ABAP version(or a parser error), \"" + tok.getStr() + "\"";
              const issue = Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity);
              issues.push(issue);
            }
          } else if (statement.get() instanceof MacroRecursion) {
            const tok = statement.getFirstToken();
            const message = "Macro recursion detected involving \"" + tok.getStr() + "\"";
            issues.push(Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity));
          }
        }

        if (this.reg.getConfig().getRelease() === Release.v700) {
          for (const statement of file.getStatements()) {
            if (statement.getPragmas().length > 0) {
              const message = "Pragmas not allowed in v700";
              const issue = Issue.atStatement(file, statement, message, this.getMetadata().key, this.conf.severity);
              issues.push(issue);
            }
          }
        }
      }
    }

    return issues;
  }

}
