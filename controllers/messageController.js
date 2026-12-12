
import prisma from "../config/prisma.js";

// ============================================
// CREATE TICKET MESSAGE
// ============================================

export const createTicketMessage = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { organizationId, content, type } = req.body;
    const userId = req.user?.id;

    // 1. Verify authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // 2. Validate required fields
    if (
      !organizationId ||
      !ticketId ||
      typeof content !== "string" ||
      !content.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Organization ID, ticket ID and message content are required",
      });
    }

    // 3. Validate message type
    const messageType = type || "PUBLIC_REPLY";

    if (!["PUBLIC_REPLY", "INTERNAL_NOTE"].includes(messageType)) {
      return res.status(400).json({
        success: false,
        message: "Invalid message type",
      });
    }

    // 4. Verify active organization membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!membership || membership.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // 5. Verify ticket belongs to organization
    const ticket = await prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId,
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found in this organization",
      });
    }

    // 6. Create message and update ticket activity
    const message = await prisma.$transaction(async (tx) => {
      const createdMessage = await tx.ticketMessage.create({
        data: {
          ticketId,
          organizationId,
          senderUserId: userId,
          senderCustomerId: null,
          content: content.trim(),
          type: messageType,
        },
        include: {
          senderUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          senderCustomer: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      });

      await tx.ticket.update({
        where: {
          id: ticketId,
        },
        data: {
          updatedAt: new Date(),
        },
      });

      return createdMessage;
    });

    // 7. Return response
    return res.status(201).json({
      success: true,
      message: "Ticket message created successfully",
      data: message,
    });
  } catch (error) {
    console.error("Create ticket message error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create ticket message",
    });
  }
};

// ============================================
// GET TICKET CONVERSATION
// ============================================

export const getTicketMessages = async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { organizationId } = req.query;
    const userId = req.user?.id;

    // 1. Verify authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // 2. Validate organization ID
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: "Organization ID is required",
      });
    }

    // 3. Validate pagination
    const rawPage = req.query.page ?? "1";
    const rawLimit = req.query.limit ?? "20";

    const page = Number(rawPage);
    const limit = Number(rawLimit);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Page must be positive and limit must be between 1 and 100",
      });
    }

    const skip = (page - 1) * limit;

    // 4. Verify active organization membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!membership || membership.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // 5. Verify ticket belongs to organization
    const ticket = await prisma.ticket.findFirst({
      where: {
        id: ticketId,
        organizationId,
      },
      select: {
        id: true,
        subject: true,
        status: true,
        priority: true,
        createdAt: true,
      },
    });

    if (!ticket) {
      return res.status(404).json({
        success: false,
        message: "Ticket not found in this organization",
      });
    }

    // 6. Fetch messages and total count
    const messageFilter = {
      ticketId,
      organizationId,
      deletedAt: null,
    };

    const [messages, totalMessages] = await prisma.$transaction([
      prisma.ticketMessage.findMany({
        where: messageFilter,
        include: {
          senderUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          senderCustomer: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: [
          {
            createdAt: "asc",
          },
          {
            id: "asc",
          },
        ],
        skip,
        take: limit,
      }),

      prisma.ticketMessage.count({
        where: messageFilter,
      }),
    ]);

    // 7. Calculate pagination
    const totalPages = Math.ceil(totalMessages / limit);

    // 8. Return conversation
    return res.status(200).json({
      success: true,
      message: "Ticket conversation fetched successfully",
      data: {
        ticket,
        messages,
        pagination: {
          currentPage: page,
          limit,
          totalMessages,
          totalPages,
          hasNextPage: page < totalPages,
          hasPreviousPage: page > 1,
        },
      },
    });
  } catch (error) {
    console.error("Get ticket messages error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch ticket conversation",
    });
  }
};



// ============================================
// UPDATE TICKET MESSAGE
// ============================================

export const updateTicketMessage = async (req, res) => {
  try {
    const { ticketId, messageId } = req.params;
    const { organizationId, content } = req.body;
    const userId = req.user?.id;

    // 1. Verify authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // 2. Validate input
    if (
      !organizationId ||
      typeof content !== "string" ||
      !content.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Organization ID and message content are required",
      });
    }

    // 3. Verify active organization membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!membership || membership.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // 4. Find message belonging to this ticket and organization
    const existingMessage = await prisma.ticketMessage.findFirst({
      where: {
        id: messageId,
        ticketId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingMessage) {
      return res.status(404).json({
        success: false,
        message: "Message not found",
      });
    }

    // 5. Only original sender can edit their message
    if (existingMessage.senderUserId !== userId) {
      return res.status(403).json({
        success: false,
        message: "You can only edit your own messages",
      });
    }

    // 6. Update message
    const updatedMessage = await prisma.ticketMessage.update({
      where: {
        id: messageId,
      },
      data: {
        content: content.trim(),
        editedAt: new Date(),
      },
      include: {
        senderUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        senderCustomer: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket message updated successfully",
      data: updatedMessage,
    });

  } catch (error) {
    console.error("Update ticket message error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update ticket message",
    });
  }
};



 // ============================================
 // DELETE TICKET MESSAGE (SOFT DELETE)
 // ============================================

export const deleteTicketMessage = async (req, res) => {
  try {
    const { ticketId, messageId } = req.params;
    const { organizationId } = req.body;
    const userId = req.user?.id;

    // 1. Verify authentication
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    // 2. Validate organization ID
    if (!organizationId) {
      return res.status(400).json({
        success: false,
        message: "Organization ID is required",
      });
    }

    // 3. Verify active organization membership
    const membership = await prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId,
        },
      },
      select: {
        id: true,
        status: true,
      },
    });

    if (!membership || membership.status !== "ACTIVE") {
      return res.status(403).json({
        success: false,
        message: "You are not an active member of this organization",
      });
    }

    // 4. Find message within the specified ticket and organization
    const existingMessage = await prisma.ticketMessage.findFirst({
      where: {
        id: messageId,
        ticketId,
        organizationId,
        deletedAt: null,
      },
    });

    if (!existingMessage) {
      return res.status(404).json({
        success: false,
        message: "Message not found or already deleted",
      });
    }

    // 5. Only the original sender can delete their message
    if (existingMessage.senderUserId !== userId) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own messages",
      });
    }

    // 6. Soft delete the message
    const deletedMessage = await prisma.ticketMessage.update({
      where: {
        id: messageId,
      },
      data: {
        deletedAt: new Date(),
      },
      select: {
        id: true,
        ticketId: true,
        type: true,
        deletedAt: true,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Ticket message deleted successfully",
      data: deletedMessage,
    });

  } catch (error) {
    console.error("Delete ticket message error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete ticket message",
    });
  }
};
