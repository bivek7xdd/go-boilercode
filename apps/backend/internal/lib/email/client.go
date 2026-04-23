package email

import (
	"bytes"
	"fmt"
	"html/template"

	"github.com/pkg/errors"
	"github.com/resend/resend-go/v2"
	"github.com/rs/zerolog"
	"github.com/sriniously/go-boilerplate/internal/config"
)

type Client struct {
	client        *resend.Client
	logger        *zerolog.Logger
	emailFrom     string
	emailFromName string
}

func NewClient(cfg *config.Config, logger *zerolog.Logger) *Client {
	// Set defaults if not configured
	emailFrom := cfg.Integration.EmailFrom
	if emailFrom == "" {
		emailFrom = "onboarding@resend.dev"
	}

	emailFromName := cfg.Integration.EmailFromName
	if emailFromName == "" {
		emailFromName = "Boilerplate"
	}

	return &Client{
		client:        resend.NewClient(cfg.Integration.ResendAPIKey),
		logger:        logger,
		emailFrom:     emailFrom,
		emailFromName: emailFromName,
	}
}

func (c *Client) SendEmail(to, subject string, templateName Template, data map[string]string) error {
	tmplPath := fmt.Sprintf("%s/%s.html", "templates/emails", templateName)

	tmpl, err := template.ParseFiles(tmplPath)
	if err != nil {
		return errors.Wrapf(err, "failed to parse email template %s", templateName)
	}

	var body bytes.Buffer
	if err := tmpl.Execute(&body, data); err != nil {
		return errors.Wrapf(err, "failed to execute email template %s", templateName)
	}

	params := &resend.SendEmailRequest{
		From:    fmt.Sprintf("%s <%s>", c.emailFromName, c.emailFrom),
		To:      []string{to},
		Subject: subject,
		Html:    body.String(),
	}

	_, err = c.client.Emails.Send(params)
	if err != nil {
		return fmt.Errorf("failed to send email: %w", err)
	}

	return nil
}
