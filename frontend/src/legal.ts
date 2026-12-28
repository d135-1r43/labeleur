/**
 * The legal notice and privacy policy of labeleur.com. They name its operator
 * and describe its server, so other installations must not show them: whoever
 * runs one needs their own. See "Legal pages" in README.md.
 */
export const showsLegal = (hostname: string) => ['labeleur.com', 'localhost', '127.0.0.1'].includes(hostname);

export type LegalPageId = 'imprint' | 'privacy';
export type LegalLang = 'de' | 'en';

export const LEGAL_PATHS: Record<LegalPageId, string> = { imprint: '/impressum', privacy: '/datenschutz' };

/** The legal page at a path, if this installation has it. */
export function legalPageAt(pathname: string, hostname: string): LegalPageId | undefined {
  if (!showsLegal(hostname)) return undefined;
  const path = pathname.replace(/\/$/, '');
  return (Object.keys(LEGAL_PATHS) as LegalPageId[]).find((id) => LEGAL_PATHS[id] === path);
}

export interface LegalSection {
  title: string;
  text: string[];
  list?: string[];
}
export interface LegalText {
  title: string;
  intro?: string;
  sections: LegalSection[];
}

const ADDRESS = 'Markus Herhoffer\nScheyerer Str. 50\n85276 Pfaffenhofen a. d. Ilm';
const MAIL = 'markus@herhoffer.net';
const SOURCE = 'https://github.com/d135-1r43/labeleur';

export const LEGAL: Record<LegalPageId, Record<LegalLang, LegalText>> = {
  imprint: {
    de: {
      title: 'Impressum',
      sections: [
        { title: 'Angaben gemäß § 5 DDG', text: [`${ADDRESS}\nDeutschland`] },
        { title: 'Kontakt', text: [`E-Mail: ${MAIL}\nWeb: https://herhoffer.net`] },
        { title: 'Verantwortlich für den Inhalt nach § 18 Abs. 2 MStV', text: ['Markus Herhoffer, Anschrift wie oben'] },
        { title: 'Art des Angebots', text: [`Labeleur ist ein privates, nicht-kommerzielles Open-Source-Projekt. Die Nutzung ist kostenlos. Der Quelltext steht unter der MIT-Lizenz: ${SOURCE}`] },
        {
          title: 'Haftung für Inhalte',
          text: [
            'Als Diensteanbieter bin ich für eigene Inhalte auf diesen Seiten nach den allgemeinen Gesetzen verantwortlich. Datensätze, Logos und Etiketten geben die Nutzerinnen und Nutzer selbst ein. Ich bin nicht verpflichtet, solche fremden Informationen zu überwachen oder nach Umständen zu forschen, die auf eine rechtswidrige Tätigkeit hinweisen.',
            'Verpflichtungen zur Entfernung oder Sperrung von Informationen nach den allgemeinen Gesetzen bleiben unberührt. Sobald ich von einer konkreten Rechtsverletzung erfahre, entferne ich die Inhalte umgehend. Hinweise bitte an die oben genannte E-Mail-Adresse.',
          ],
        },
        { title: 'Haftung für Links', text: ['Dieses Angebot enthält Links zu externen Websites, auf deren Inhalte ich keinen Einfluss habe. Für sie ist stets der jeweilige Anbieter verantwortlich. Bei Bekanntwerden von Rechtsverletzungen entferne ich derartige Links umgehend.'] },
        { title: 'Marken', text: ['Labeleur steht in keiner Verbindung zu Brother. Genannte Marken- und Produktnamen gehören ihren jeweiligen Inhabern und dienen nur der Beschreibung.'] },
        { title: 'Verbraucherstreitbeilegung', text: ['Ich bin nicht bereit und nicht verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.'] },
      ],
    },
    en: {
      title: 'Legal notice',
      intro: 'This notice is required by German law. The German version is the binding one.',
      sections: [
        { title: 'Information according to § 5 DDG', text: [`${ADDRESS}\nGermany`] },
        { title: 'Contact', text: [`Email: ${MAIL}\nWeb: https://herhoffer.net`] },
        { title: 'Responsible for the content according to § 18 (2) MStV', text: ['Markus Herhoffer, address as above'] },
        { title: 'About this service', text: [`Labeleur is a private, non-commercial open source project. It is free to use. The source code is available under the MIT License: ${SOURCE}`] },
        {
          title: 'Liability for content',
          text: [
            'As the provider I am responsible for my own content on these pages under general law. Records, logos and labels are entered by the users themselves. I am not obliged to monitor such third-party information or to look for signs of unlawful activity.',
            'Obligations to remove or block information under general law remain unaffected. As soon as I learn of a specific infringement, I remove the content without delay. Please report it to the email address above.',
          ],
        },
        { title: 'Liability for links', text: ['This service links to external websites whose content I cannot influence. Their respective providers are responsible for them. If I learn of an infringement, I remove the link without delay.'] },
        { title: 'Trademarks', text: ['Labeleur is not affiliated with Brother. Brand and product names belong to their respective owners and are used for description only.'] },
        { title: 'Consumer dispute resolution', text: ['I am neither willing nor obliged to take part in dispute resolution proceedings before a consumer arbitration board.'] },
      ],
    },
  },

  privacy: {
    de: {
      title: 'Datenschutzerklärung',
      intro: 'Kurz gesagt: keine Werbung, kein Tracking, keine Analyse. Gespeichert wird, was Sie für Ihre Etiketten eingeben.',
      sections: [
        { title: 'Verantwortlicher', text: [`${ADDRESS}\nDeutschland\nE-Mail: ${MAIL}`] },
        {
          title: 'Wenn Sie die Seite aufrufen',
          text: [
            'Ihr Browser überträgt technisch notwendige Verbindungsdaten, vor allem Ihre IP-Adresse, die aufgerufene Adresse, den Zeitpunkt und die Browserkennung. Ohne sie lässt sich die Seite nicht ausliefern. Sie können in technischen Protokollen stehen, etwa bei Fehlern und fehlgeschlagenen Anmeldungen, um Störungen und Angriffe zu erkennen.',
            'Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse ist ein sicherer und zuverlässiger Betrieb. Schriften und Bilder kommen vom selben Server. Es werden keine Inhalte von Dritten nachgeladen.',
          ],
        },
        {
          title: 'Wenn Sie ein Konto haben',
          text: [
            'Gespeichert werden Ihr Name, Ihre E-Mail-Adresse und Ihr Passwort als Hash. Die E-Mail-Adresse dient dazu, Ihr Konto zu bestätigen, Ihr Passwort zurückzusetzen und Einladungen zuzuordnen. Werbung bekommen Sie nicht.',
            'Dazu kommt, was Sie in Labeleur anlegen:',
          ],
          list: [
            'Ihre Datensätze: Adressen, Inventar, Lagerorte, Cases, Rezepte und Schilder',
            'Ihre Markenidentitäten mit Name, Anschrift und Logo',
            'Ihre Einstellungen und Bandvorlagen',
            'Ihre Druckaufträge mit den fertigen Etiketten als PDF',
            'API-Schlüssel, nur als Hash, mit Name und Zeitpunkt der letzten Nutzung',
          ],
        },
        {
          title: 'Rechtsgrundlage und Speicherdauer',
          text: [
            `Rechtsgrundlage für die Daten Ihres Kontos ist Art. 6 Abs. 1 lit. b DSGVO. Sie bleiben gespeichert, bis Sie sie löschen oder Ihr Konto gelöscht wird. Datensätze, Markenidentitäten und API-Schlüssel löschen Sie selbst in der App. Druckaufträge lassen sich dort nicht einzeln löschen. Um sie oder Ihr Konto mit allen Daten löschen zu lassen, schreiben Sie an ${MAIL}.`,
            'Gelöschte Daten können noch bis zu 10 Tage in Sicherungskopien enthalten sein, die ebenfalls bei Hetzner liegen.',
          ],
        },
        {
          title: 'Daten anderer Personen',
          text: ['Tragen Sie Daten anderer Personen ein, zum Beispiel Kundenadressen, sind Sie selbst dafür verantwortlich, dass Sie das dürfen. Ich verarbeite diese Daten nur, um Labeleur für Sie zu betreiben. Brauchen Sie dafür einen Vertrag zur Auftragsverarbeitung, schreiben Sie mir vorher.'],
        },
        {
          title: 'Wenn Sie mit anderen zusammenarbeiten',
          text: [
            'Laden Sie jemanden ein, wird dessen E-Mail-Adresse zusammen mit Ihrem Namen gespeichert und die Einladung dorthin geschickt. Eine Einladung gilt 14 Tage. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse ist, die gewünschte Zusammenarbeit zu ermöglichen.',
            'Alle Mitglieder einer Organisation sehen Name und E-Mail-Adresse der anderen und arbeiten mit denselben Datensätzen, Markenidentitäten, Einstellungen und Druckaufträgen.',
          ],
        },
        {
          title: 'Wenn Sie einen KI-Assistenten oder andere Dienste verbinden',
          text: ['Das passiert nur, wenn Sie es selbst einrichten und erlauben. Der Assistent oder Dienst kann dann Ihre Datensätze lesen und ändern, auch die Adressen Ihrer Kontakte. Sein Anbieter verarbeitet diese Daten nach eigenen Bedingungen, möglicherweise außerhalb der EU. Rechtsgrundlage für die Weitergabe ist Art. 6 Abs. 1 lit. b DSGVO.'],
        },
        {
          title: 'Wenn Sie mir schreiben',
          text: ['Ihre E-Mail verarbeite ich, um sie zu beantworten. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO; das berechtigte Interesse ist die Bearbeitung Ihres Anliegens. Ich lösche sie, sobald sie dafür nicht mehr gebraucht wird und keine gesetzlichen Pflichten entgegenstehen.'],
        },
        {
          title: 'Cookies und Speicher im Browser',
          text: ['Labeleur nutzt nur, was für den Betrieb unbedingt erforderlich ist. Eine Einwilligung ist dafür nach § 25 Abs. 2 Nr. 2 TDDDG nicht nötig, deshalb gibt es kein Cookie-Banner.'],
          list: [
            'Cookies für die Anmeldung: Sie entstehen erst, wenn Sie sich anmelden oder registrieren, und halten Sie angemeldet.',
            'Lokaler Speicher: Ihre Arbeitseinstellungen, etwa Label-Typ, Rolle, Drucker, Auswahl und Ansicht. Diese Einträge bleiben, bis Sie sie im Browser löschen.',
          ],
        },
        {
          title: 'Wer die Daten bekommt',
          text: [
            'Server und E-Mail-Versand von Labeleur laufen bei der Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Deutschland. Hetzner verarbeitet die Daten in meinem Auftrag.',
            `E-Mails an ${MAIL} liegen bei Microsoft (Microsoft 365). Dabei kann es zu einer Übermittlung in die USA kommen; Microsoft ist nach dem EU-US Data Privacy Framework zertifiziert.`,
            'Davon abgesehen gebe ich keine Daten weiter, es sei denn, ich bin gesetzlich dazu verpflichtet.',
          ],
        },
        {
          title: 'Ihre Rechte',
          text: [
            `Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit (Art. 15 bis 20 DSGVO). Schreiben Sie dafür an ${MAIL}.`,
            'Widerspruchsrecht: Gegen jede Verarbeitung, die auf Art. 6 Abs. 1 lit. f DSGVO beruht, können Sie aus Gründen, die sich aus Ihrer besonderen Situation ergeben, jederzeit Widerspruch einlegen (Art. 21 DSGVO).',
            'Sie können sich außerdem bei einer Datenschutz-Aufsichtsbehörde beschweren. Zuständig ist das Bayerische Landesamt für Datenschutzaufsicht: https://www.lda.bayern.de',
            'Angaben sind freiwillig. Ohne Name und E-Mail-Adresse können Sie aber kein Konto anlegen. Eine automatisierte Entscheidungsfindung im Sinne von Art. 22 DSGVO findet nicht statt.',
          ],
        },
        { title: 'Stand', text: ['Dezember 2026'] },
      ],
    },
    en: {
      title: 'Privacy policy',
      intro: 'In short: no ads, no tracking, no analytics. What is stored is what you enter for your labels.',
      sections: [
        { title: 'Controller', text: [`${ADDRESS}\nGermany\nEmail: ${MAIL}`] },
        {
          title: 'When you open the site',
          text: [
            'Your browser sends connection data that is technically necessary, above all your IP address, the address you open, the time and your browser’s identification. The site cannot be delivered without it. It may appear in technical logs, for example after errors and failed sign-ins, which help to spot faults and attacks.',
            'The legal basis is Art. 6 (1) (f) GDPR; the legitimate interest is a secure and reliable service. Fonts and images come from the same server. Nothing is loaded from third parties.',
          ],
        },
        {
          title: 'When you have an account',
          text: [
            'Labeleur stores your name, your email address and your password as a hash. The email address is used to confirm your account, to reset your password and to match invitations. You will not get any advertising.',
            'Added to that is what you create in Labeleur:',
          ],
          list: [
            'your records: addresses, inventory, storage locations, cases, recipes and signs',
            'your brand identities with name, address and logo',
            'your settings and tape presets',
            'your print jobs with the finished labels as a PDF',
            'API keys, only as a hash, with their name and when they were last used',
          ],
        },
        {
          title: 'Legal basis and storage period',
          text: [
            `The legal basis for your account’s data is Art. 6 (1) (b) GDPR. It is kept until you delete it or your account is deleted. You can delete records, brand identities and API keys yourself in the app. Print jobs cannot be deleted one by one there. To have them, or your account with all its data, deleted, write to ${MAIL}.`,
            'Deleted data may remain in backup copies, which are also kept at Hetzner, for up to 10 days.',
          ],
        },
        {
          title: 'Other people’s data',
          text: ['If you enter other people’s data, such as customer addresses, you are responsible for being allowed to do so. I only process this data to run Labeleur for you. If you need a data processing agreement for it, please write to me first.'],
        },
        {
          title: 'When you work with others',
          text: [
            'If you invite someone, their email address is stored together with your name, and the invitation is sent there. An invitation is valid for 14 days. The legal basis is Art. 6 (1) (f) GDPR; the legitimate interest is making the collaboration you want possible.',
            'All members of an organisation see each other’s name and email address and work with the same records, brand identities, settings and print jobs.',
          ],
        },
        {
          title: 'When you connect an AI assistant or other services',
          text: ['This only happens if you set it up and allow it yourself. The assistant or service can then read and change your records, including your contacts’ addresses. Its provider processes this data under its own terms, possibly outside the EU. The legal basis for passing it on is Art. 6 (1) (b) GDPR.'],
        },
        {
          title: 'When you write to me',
          text: ['I process your email in order to answer it. The legal basis is Art. 6 (1) (f) GDPR; the legitimate interest is dealing with your request. I delete it once it is no longer needed for that and no legal obligations prevent it.'],
        },
        {
          title: 'Cookies and browser storage',
          text: ['Labeleur only uses what is strictly necessary to work. Under § 25 (2) no. 2 TDDDG this needs no consent, so there is no cookie banner.'],
          list: [
            'Sign-in cookies: they are only set when you sign in or register, and keep you signed in.',
            'Local storage: your working settings, such as label type, roll, printer, selection and view. These entries stay until you clear them in your browser.',
          ],
        },
        {
          title: 'Who receives the data',
          text: [
            'Labeleur’s server and outgoing email are run by Hetzner Online GmbH, Industriestr. 25, 91710 Gunzenhausen, Germany. Hetzner processes the data on my behalf.',
            `Emails to ${MAIL} are kept at Microsoft (Microsoft 365). This may involve a transfer to the USA; Microsoft is certified under the EU-US Data Privacy Framework.`,
            'Apart from that I pass on no data unless the law requires it.',
          ],
        },
        {
          title: 'Your rights',
          text: [
            `You have the right to access, rectification, erasure, restriction of processing and data portability (Art. 15 to 20 GDPR). Write to ${MAIL}.`,
            'Right to object: you can object at any time, on grounds relating to your particular situation, to any processing based on Art. 6 (1) (f) GDPR (Art. 21 GDPR).',
            'You can also complain to a data protection authority. The one responsible is the Bayerisches Landesamt für Datenschutzaufsicht: https://www.lda.bayern.de',
            'Providing data is voluntary. However, you cannot create an account without a name and an email address. There is no automated decision-making within the meaning of Art. 22 GDPR.',
          ],
        },
        { title: 'Last updated', text: ['December 2026'] },
      ],
    },
  },
};
