
import prisma from "../config/prisma.js";
import aiService from "../services/aiService.js";

const isValidUUID = (value) => {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value
    )
  );
};

// Analyze a ticket using AI

export const analyzeTicket = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { organizationId } = req.body;

    if (
      !isValidUUID(ticketId) ||
      !isValidUUID(organizationId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket and organization IDs are required",
      });
    }

    // Verify that the ticket belongs to the organization
    const ticket = await prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId,
      },
      select: {
        id: true,
        subject: true,
        description: true,
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    // Fetch the latest 20 public messages only
    const recentMessages = await prisma.ticketMessage.findMany({
      where: {
        ticketId: ticket.id,
        organizationId,
        type: "PUBLIC_REPLY",
        deletedAt: null,
      },
      select: {
        content: true,
        senderUserId: true,
        senderCustomerId: true,
        createdAt: true,
      },
      orderBy: {
        createdAt: "desc",
      },
      take: 20,
    });

    // Reverse to restore chronological order
    const conversation = recentMessages
      .reverse()
      .map((message) => ({
        sender: message.senderCustomerId
          ? "CUSTOMER"
          : "SUPPORT_AGENT",
        content: message.content,
        createdAt: message.createdAt,
      }));

    // Generate context-aware AI analysis
    const analysis = await aiService.analyzeTicket({
      subject: ticket.subject,
      description: ticket.description,
      conversation,
    });

    // Save analysis without modifying the original ticket
    const savedAnalysis = await prisma.ticketAIAnalysis.create({
      data: {
        ticketId: ticket.id,
        suggestedCategory: analysis.category,
        suggestedPriority: analysis.priority,
        sentiment: analysis.sentiment,
        intent: analysis.intent,
        summary: analysis.summary,
        suggestedReply: analysis.suggestedReply,
        confidence: analysis.confidence,
        model: analysis.model,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Ticket analyzed successfully using conversation context",
      conversationMessagesUsed: conversation.length,
      data: savedAnalysis,
    });
  } catch (error) {
    console.error("Analyze ticket error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to analyze ticket",
    });
  }
};


// Get AI analysis history for a ticket
export const getTicketAIAnalyses = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { organizationId } = req.query;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: "Organization ID is required",
      });
    }

    const ticket = await prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId,
      },
      select: {
        id: true,
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    const analyses = await prisma.ticketAIAnalysis.findMany({
      where: {
        ticketId: ticket.id,
      },
      orderBy: {
        analyzedAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      count: analyses.length,
      data: analyses,
    });
  } catch (error) {
    console.error("Get ticket AI analyses error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve AI analyses",
    });
  }
};

export const applyTicketAIAnalysis = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { organizationId, analysisId, fields } = req.body;
    const appliedById = req.user?.id;

    // Validate IDs
    if (
      !isValidUUID(ticketId) ||
      !isValidUUID(organizationId) ||
      !isValidUUID(analysisId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket, organization and analysis IDs are required",
      });
    }

    if (!appliedById || !isValidUUID(appliedById)) {
      return res.status(401).json({
        success: false,
        message: "Authenticated user information is missing",
      });
    }

    // Validate selected fields
    const allowedFields = ["priority", "category"];

    if (
      !Array.isArray(fields) ||
      fields.length === 0 ||
      fields.some((field) => !allowedFields.includes(field)) ||
      new Set(fields).size !== fields.length
    ) {
      return res.status(400).json({
        success: false,
        message: "Select priority, category, or both",
      });
    }

    // Verify ticket belongs to the organization
    const ticket = await prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId,
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    // Verify analysis belongs to this ticket
    const analysis = await prisma.ticketAIAnalysis.findFirst({
      where: {
        id: analysisId,
        ticketId,
        ticket: {
          organizationId,
        },
      },
    });

    if (!analysis) {
      return res.status(404).json({
        success: false,
        message: "AI analysis not found for this ticket",
      });
    }

    // Prepare ticket update
    const updateData = {};

    if (fields.includes("priority")) {
      updateData.priority = analysis.suggestedPriority;
    }

    if (fields.includes("category")) {
      updateData.category = analysis.suggestedCategory;
    }

    // Update ticket and create audit log atomically
    const result = await prisma.$transaction(async (tx) => {
      const updatedTicket = await tx.ticket.update({
        where: {
          id: ticketId,
        },
        data: updateData,
        select: {
          id: true,
          subject: true,
          priority: true,
          category: true,
          status: true,
          updatedAt: true,
        },
      });

      const auditLog = await tx.ticketAIApplication.create({
        data: {
          organizationId,
          ticketId,
          analysisId,
          appliedById,

          previousPriority: fields.includes("priority")
            ? ticket.priority
            : null,

          newPriority: fields.includes("priority")
            ? analysis.suggestedPriority
            : null,

          previousCategory: fields.includes("category")
            ? ticket.category
            : null,

          newCategory: fields.includes("category")
            ? analysis.suggestedCategory
            : null,

          appliedFields: fields,
        },
      });

      return {
        updatedTicket,
        auditLog,
      };
    });

    return res.status(200).json({
      success: true,
      message: "AI recommendations applied and audit log created successfully",
      appliedFields: fields,
      data: result.updatedTicket,
      audit: result.auditLog,
    });
  } catch (error) {
    console.error("Apply AI analysis error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to apply AI recommendations",
    });
  }
};


export const getTicketAIApplicationHistory = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { organizationId } = req.query;

    if (!isValidUUID(ticketId) || !isValidUUID(organizationId)) {
      return res.status(400).json({
        success: false,
        message: "Valid ticket and organization IDs are required",
      });
    }

    // Verify ticket belongs to the organization
    const ticket = await prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId,
      },
      select: {
        id: true,
        subject: true,
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found",
      });
    }

    // Fetch audit history
    const applications = await prisma.ticketAIApplication.findMany({
      where: {
        ticketId,
        organizationId,
      },
      include: {
        appliedBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        analysis: {
          select: {
            suggestedCategory: true,
            suggestedPriority: true,
            sentiment: true,
            model: true,
          },
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    return res.status(200).json({
      success: true,
      ticket,
      count: applications.length,
      data: applications,
    });
  } catch (error) {
    console.error("Get AI application history error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to retrieve AI application history",
    });
  }
};



export const sendSuggestedReply = async (req, res) => {
  try {
    const { organizationId, analysisId } = req.body;
    const { ticketId } = req.params;
    const userId = req.user?.id;

    // Validate required IDs
    if (
      !isValidUUID(organizationId) ||
      !isValidUUID(ticketId) ||
      !isValidUUID(analysisId) ||
      !isValidUUID(userId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid organization, ticket, analysis, or user ID.",
      });
    }

    const result = await prisma.$transaction(async (tx) => {
      // Verify that the ticket belongs to the organization
      const ticket = await tx.ticket.findFirst({
        where: {
          id: ticketId,
          organizationId,
        },
        select: {
          id: true,
          subject: true,
          status: true,
        },
      });

      if (!ticket) {
        const error = new Error("Ticket not found.");
        error.statusCode = 404;
        throw error;
      }

      // Verify that the AI analysis belongs to this ticket
      const analysis = await tx.ticketAIAnalysis.findFirst({
        where: {
          id: analysisId,
          ticketId,
        },
        select: {
          id: true,
          suggestedReply: true,
        },
      });

      if (!analysis) {
        const error = new Error("AI analysis not found for this ticket.");
        error.statusCode = 404;
        throw error;
      }

      const content = analysis.suggestedReply?.trim();

      if (!content) {
        const error = new Error("The AI suggested reply is empty.");
        error.statusCode = 422;
        throw error;
      }

      // Save the agent-approved reply as a public message
      const message = await tx.ticketMessage.create({
        data: {
          ticketId,
          organizationId,
          senderUserId: userId,
          senderCustomerId: null,
          aiAnalysisId: analysis.id,
          content,
          type: "PUBLIC_REPLY",
        },
        include: {
          senderUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          aiAnalysis: {
            select: {
              id: true,
              model: true,
            },
          },
        },
      });

      return { ticket, message };
    });

    return res.status(201).json({
      success: true,
      message: "AI suggested reply sent successfully.",
      data: result,
    });
  } catch (error) {
    console.error("Send AI suggested reply error:", error);

    return res.status(error.statusCode || 500).json({
      success: false,
      message: error.statusCode
        ? error.message
        : "Failed to send AI suggested reply.",
    });
  }
};

